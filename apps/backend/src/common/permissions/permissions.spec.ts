import { DEFAULT_ROLES, defaultRolesData, hasLevel, parsePermissions } from './permissions';

describe('parsePermissions', () => {
  it('fills missing areas with none', () => {
    expect(parsePermissions({ produtos: 'edit' })).toEqual({
      produtos: 'edit', estoque: 'none', parceiros: 'none',
      pedidos: 'none', financeiro: 'none', relatorios: 'none',
    });
  });
  it.each([null, undefined, ['*'], 'edit', 42, { produtos: 'admin' }, { foo: 'edit' }])(
    'treats %p as no access', (raw) => {
      expect(Object.values(parsePermissions(raw)).every((l) => l === 'none')).toBe(true);
    });
});
describe('hasLevel', () => {
  const p = parsePermissions({ produtos: 'edit', estoque: 'view' });
  it('edit includes view', () => expect(hasLevel(p, 'produtos', 'view')).toBe(true));
  it('view is not edit', () => expect(hasLevel(p, 'estoque', 'edit')).toBe(false));
  it('none grants nothing', () => expect(hasLevel(p, 'financeiro', 'view')).toBe(false));
  it('anything satisfies none', () => expect(hasLevel(p, 'financeiro', 'none')).toBe(true));
});
describe('DEFAULT_ROLES', () => {
  it('matches the spec table', () => {
    const byName = Object.fromEntries(DEFAULT_ROLES.map((r) => [r.name, r]));
    expect(Object.keys(byName)).toEqual(['Administrador', 'Financeiro', 'Estoque', 'Vendas', 'Somente consulta']);
    expect(byName['Administrador']).toMatchObject({ isAdmin: true, isSystem: true });
    expect(Object.values(byName['Administrador'].permissions).every((l) => l === 'edit')).toBe(true);
    expect(byName['Estoque'].permissions).toEqual({ produtos: 'edit', estoque: 'edit', parceiros: 'view', pedidos: 'view', financeiro: 'none', relatorios: 'view' });
    expect(byName['Vendas'].permissions).toEqual({ produtos: 'view', estoque: 'view', parceiros: 'edit', pedidos: 'edit', financeiro: 'none', relatorios: 'view' });
    expect(byName['Financeiro'].permissions).toEqual({ produtos: 'view', estoque: 'view', parceiros: 'view', pedidos: 'view', financeiro: 'edit', relatorios: 'view' });
    expect(byName['Somente consulta'].permissions).toEqual({ produtos: 'view', estoque: 'view', parceiros: 'view', pedidos: 'view', financeiro: 'view', relatorios: 'view' });
    expect(DEFAULT_ROLES.filter((r) => r.isAdmin)).toHaveLength(1);
  });
  it('defaultRolesData adds companyId', () => {
    const data = defaultRolesData('c1');
    expect(data).toHaveLength(5);
    expect(data.every((r) => r.companyId === 'c1')).toBe(true);
  });
});
