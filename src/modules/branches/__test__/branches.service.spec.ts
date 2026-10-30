import { NotFoundException } from '@nestjs/common';
import { BranchesService } from '../branches.service.js';

function build(found: unknown = { id: 'b1', name: 'Old', address: 'Addr', shopType: null, setupCompletedAt: null }, cached: unknown = null) {
  const branches = {
    findOneBy: vi.fn().mockResolvedValue(found),
    find: vi.fn().mockResolvedValue(found ? [found] : []),
    save: vi.fn((v: object) => Promise.resolve(v)),
  };
  const guest = { revalidateMenuCache: vi.fn().mockResolvedValue(undefined) };
  const redis = {
    getJson: vi.fn().mockResolvedValue(cached),
    setJson: vi.fn().mockResolvedValue(undefined),
    del: vi.fn().mockResolvedValue(1),
  };
  return {
    service: new BranchesService(branches as never, guest as never, redis as never),
    branches,
    guest,
    redis,
  };
}

describe('BranchesService', () => {
  it('returns the caller branch', async () => {
    const { service } = build();
    await expect(service.get('b1')).resolves.toEqual({
      id: 'b1',
      name: 'Old',
      address: 'Addr',
      shopType: null,
      setupCompleted: false,
    });
  });

  it('renames, keeps the address when omitted, and busts the guest menu cache', async () => {
    const { service, guest } = build();
    await expect(service.update('b1', { name: 'Iubebe' })).resolves.toMatchObject({
      name: 'Iubebe',
      address: 'Addr',
    });
    expect(guest.revalidateMenuCache).toHaveBeenCalledWith('b1');
  });

  it('drops the public name cache on rename', async () => {
    const { service, redis } = build();
    await service.update('b1', { name: 'Iubebe' });
    expect(redis.del).toHaveBeenCalledWith('branch:public');
  });

  it('caches the public name after the first DB read', async () => {
    const { service, branches, redis } = build();
    await expect(service.getPublic()).resolves.toEqual({ name: 'Old', shopType: null, setupCompleted: false });
    expect(branches.find).toHaveBeenCalledTimes(1);
    expect(redis.setJson).toHaveBeenCalledWith('branch:public', { name: 'Old', shopType: null, setupCompleted: false }, 1800);
  });

  it('serves the public name from cache without touching the DB', async () => {
    const { service, branches } = build(undefined, { name: 'Cached', shopType: 'food', setupCompleted: true });
    await expect(service.getPublic()).resolves.toEqual({ name: 'Cached', shopType: 'food', setupCompleted: true });
    expect(branches.find).not.toHaveBeenCalled();
  });

  it('does not cache a missing branch', async () => {
    const { service, redis } = build(null);
    await expect(service.getPublic()).rejects.toBeInstanceOf(NotFoundException);
    expect(redis.setJson).not.toHaveBeenCalled();
  });

  it('first setup stores the type, marks the shop ready and busts the caches', async () => {
    const { service, guest, redis } = build();
    await expect(service.setup('b1', { name: 'Flora', shopType: 'flower' as never })).resolves.toMatchObject({
      name: 'Flora',
      shopType: 'flower',
      setupCompleted: true,
    });
    expect(guest.revalidateMenuCache).toHaveBeenCalledWith('b1');
    expect(redis.del).toHaveBeenCalledWith('branch:public');
  });

  it('rerunning setup keeps the original completion time', async () => {
    const done = new Date('2026-01-01');
    const { service, branches } = build({ id: 'b1', name: 'A', address: null, shopType: 'food', setupCompletedAt: done });
    await service.setup('b1', { name: 'A', shopType: 'flower' as never });
    expect(branches.save).toHaveBeenCalledWith(expect.objectContaining({ setupCompletedAt: done, shopType: 'flower' }));
  });

  it('clears the address with an empty string', async () => {
    const { service } = build();
    await expect(service.update('b1', { name: 'X', address: '' })).resolves.toMatchObject({ address: null });
  });

  it('404s for an unknown branch', async () => {
    const { service } = build(null);
    await expect(service.get('x')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.update('x', { name: 'A' })).rejects.toBeInstanceOf(NotFoundException);
  });
});
