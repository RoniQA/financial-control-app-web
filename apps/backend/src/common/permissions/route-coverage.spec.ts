/**
 * Fails when any route handler of a business controller has no permission
 * decision (handler or class level) or is not behind PermissionsGuard.
 */
import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import { PATH_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { AuthController } from '../../modules/auth/auth.controller';
import { BackupController } from '../../modules/backup/backup.controller';
import { CompaniesController } from '../../modules/companies/companies.controller';
import { FinancialController } from '../../modules/financial/financial.controller';
import { FiscalController } from '../../modules/fiscal/fiscal.controller';
import { InventoryController } from '../../modules/inventory/inventory.controller';
import { InvoicesController } from '../../modules/invoices/invoices.controller';
import { OrdersController } from '../../modules/orders/orders.controller';
import { PartnersController } from '../../modules/partners/partners.controller';
import { ProductsController } from '../../modules/products/products.controller';
import { ReportsController } from '../../modules/reports/reports.controller';
import { RolesController } from '../../modules/roles/roles.controller';
import { UsersController } from '../../modules/users/users.controller';
import { WarehousesController } from '../../modules/warehouses/warehouses.controller';
import { PermissionsGuard } from './permissions.guard';
import {
  ADMIN_KEY,
  ANY_AUTH_KEY,
  PERMISSION_KEY,
} from './permissions.decorators';

const CONTROLLERS = [
  AuthController,
  BackupController,
  CompaniesController,
  FinancialController,
  FiscalController,
  InventoryController,
  InvoicesController,
  OrdersController,
  PartnersController,
  ProductsController,
  ReportsController,
  RolesController,
  UsersController,
  WarehousesController,
];

// Public by design: they run before there is a user.
const PUBLIC = new Set([
  'AuthController.login',
  'AuthController.register',
  'AuthController.refresh',
]);

const reflector = new Reflector();
const KEYS = [PERMISSION_KEY, ADMIN_KEY, ANY_AUTH_KEY];

const handlersOf = (controller: any): string[] =>
  Object.getOwnPropertyNames(controller.prototype).filter(
    (name) =>
      name !== 'constructor' &&
      typeof controller.prototype[name] === 'function' &&
      Reflect.getMetadata(PATH_METADATA, controller.prototype[name]) !==
        undefined
  );

const routes = CONTROLLERS.flatMap((controller) =>
  handlersOf(controller).map(
    (name) => [`${controller.name}.${name}`, controller, name] as const
  )
).filter(([id]) => !PUBLIC.has(id));

describe('permission coverage of every route', () => {
  it('finds the routes it is supposed to check', () => {
    expect(routes.length).toBeGreaterThan(50);
    for (const id of PUBLIC) {
      expect(
        CONTROLLERS.flatMap((c) => handlersOf(c).map((n) => `${c.name}.${n}`))
      ).toContain(id);
    }
  });

  it.each(routes)(
    '%s declares a permission decision',
    (_id, controller, name) => {
      const handler = (controller as any).prototype[name];
      const decided = KEYS.some(
        (key) =>
          reflector.get(key, handler) !== undefined ||
          reflector.get(key, controller) !== undefined
      );
      expect(decided).toBe(true);
    }
  );

  it.each(routes)(
    '%s runs behind PermissionsGuard',
    (_id, controller, name) => {
      const handler = (controller as any).prototype[name];
      const guards = [
        ...(Reflect.getMetadata('__guards__', controller) ?? []),
        ...(Reflect.getMetadata('__guards__', handler) ?? []),
      ];
      expect(guards).toContain(PermissionsGuard);
    }
  );

  it('lists every controller class found under src/modules', () => {
    const modulesDir = path.join(__dirname, '../../modules');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.controller.ts')) files.push(full);
      }
    };
    walk(modulesDir);
    expect(files.length).toBeGreaterThan(0);

    const known = new Set<unknown>(CONTROLLERS);
    const missing: string[] = [];
    for (const file of files) {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const exported = require(file);
      for (const [name, value] of Object.entries(exported)) {
        if (
          typeof value === 'function' &&
          Reflect.getMetadata(PATH_METADATA, value) !== undefined &&
          !known.has(value)
        ) {
          missing.push(`${name} (${path.basename(file)})`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
