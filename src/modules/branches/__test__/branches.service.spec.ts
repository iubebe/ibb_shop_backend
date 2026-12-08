import { NotFoundException } from '@nestjs/common';
import { loadShopType } from '../shop-type.config.js';
import { BranchesService } from '../branches.service.js';

function build(found: unknown = { id: 'b1', name: 'Old', address: 'Addr' }, cached: unknown = null, shopType?: string) {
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
  const config = { get: vi.fn().mockReturnValue(shopType) };
  return {
    service: new BranchesService(branches as never, guest as never, redis as never, config as never),
    branches,
    guest,
    redis,
  };
}

describe('BranchesService', () => {
  it('returns the caller branch', async () => {
    const { service } = build(undefined, null, 'food');
    await expect(service.get('b1')).resolves.toEqual({
      id: 'b1',
      name: 'Old',
      address: 'Addr',
      shopType: 'food',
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
    await expect(service.getPublic()).resolves.toEqual({ name: 'Old', shopType: null });
    expect(branches.find).toHaveBeenCalledTimes(1);
    expect(redis.setJson).toHaveBeenCalledWith('branch:public', { name: 'Old' }, 1800);
  });

  it('serves the public name from cache without touching the DB', async () => {
    const { service, branches } = build(undefined, { name: 'Cached' }, 'food');
    await expect(service.getPublic()).resolves.toEqual({ name: 'Cached', shopType: 'food' });
    expect(branches.find).not.toHaveBeenCalled();
  });

  it('does not cache a missing branch', async () => {
    const { service, redis } = build(null);
    await expect(service.getPublic()).rejects.toBeInstanceOf(NotFoundException);
    expect(redis.setJson).not.toHaveBeenCalled();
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

describe('loadShopType', () => {
  const cfg = (v?: string) => ({ get: () => v }) as never;
  it('is null when unset, parses a known value, and throws on a typo', () => {
    expect(loadShopType(cfg())).toBeNull();
    expect(loadShopType(cfg(' Flower '))).toBe('flower');
    expect(() => loadShopType(cfg('florist'))).toThrow(/SHOP_TYPE/);
  });
});
