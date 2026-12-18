import { CompaniesController } from './companies.controller';
import { AuthUser } from '../../common/decorators/current-user.decorator';

describe('CompaniesController.findMine', () => {
  const company = {
    id: 'company-a',
    name: 'Nova Agro',
    fiscalConfig: { csc: 'secret-csc', certificate: 'pfx' },
  };
  const service = { findById: jest.fn().mockResolvedValue(company) };
  const controller = new CompaniesController(service as never);

  const userWith = (isAdmin: boolean) =>
    ({ companyId: 'company-a', role: { isAdmin } }) as unknown as AuthUser;

  it('omits fiscalConfig for non-admin users', async () => {
    const res = await controller.findMine(userWith(false));
    expect(res).not.toHaveProperty('fiscalConfig');
    expect(res).toMatchObject({ id: 'company-a', name: 'Nova Agro' });
  });

  it('includes fiscalConfig for admins', async () => {
    const res = await controller.findMine(userWith(true));
    expect(res).toHaveProperty('fiscalConfig', company.fiscalConfig);
  });
});
