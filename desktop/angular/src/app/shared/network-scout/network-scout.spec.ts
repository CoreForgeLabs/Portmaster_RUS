import { normalizeSortOrder, SortTypes } from './network-scout';

describe('normalizeSortOrder', () => {
  it('keeps every id that is saved today', () => {
    for (const id of Object.values(SortTypes)) {
      expect(normalizeSortOrder(id)).withContext(id).toBe(id);
    }
  });

  it('maps the English labels that older versions saved', () => {
    expect(normalizeSortOrder('Static')).toBe(SortTypes.static);
    expect(normalizeSortOrder('A-Z')).toBe(SortTypes.aToZ);
    expect(normalizeSortOrder('Z-A')).toBe(SortTypes.zToA);
    expect(normalizeSortOrder('Denied Connections')).toBe(SortTypes.connectionsDenied);
    expect(normalizeSortOrder('Allowed Connections')).toBe(SortTypes.connectionsAllowed);
    expect(normalizeSortOrder('Total Bytes')).toBe(SortTypes.totalBytes);
  });

  it('falls back to the default order for an unknown value', () => {
    expect(normalizeSortOrder(undefined)).toBe(SortTypes.static);
    expect(normalizeSortOrder('')).toBe(SortTypes.static);
    expect(normalizeSortOrder('bogus')).toBe(SortTypes.static);
  });
});
