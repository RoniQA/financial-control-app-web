import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';

import { ADMIN_ROLE_NAME, defaultRolesData } from '../../common/permissions/permissions';
import { BCRYPT_ROUNDS, UsersService } from '../users/users.service';
import { PrismaService } from '../../database/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { JwtPayload } from './interfaces/jwt-payload.interface';

export const MAX_FAILED_LOGINS = 5;
export const LOCK_TIME_MS = 30 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService
  ) {}

  async validateUser(email: string, password: string) {
    const user = await this.usersService.findByEmailForAuth(email);

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Credenciais inválidas');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedException('Usuário bloqueado temporariamente');
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      await this.registerFailedLogin(user.id, user.failedLogins);
      throw new UnauthorizedException('Credenciais inválidas');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLogins: 0, lockedUntil: null, lastLogin: new Date() },
    });

    return user;
  }

  async login(loginDto: LoginDto) {
    const validated = await this.validateUser(loginDto.email, loginDto.password);
    const user = await this.usersService.findActiveForAuth(validated.id);
    if (!user) throw new UnauthorizedException('Credenciais inválidas');
    const tokens = this.issueTokens({
      sub: user.id,
      email: user.email,
      companyId: user.companyId,
    });

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        companyId: user.companyId,
        role: user.role,
      },
    };
  }

  async register(dto: RegisterDto) {
    const existingUser = await this.usersService.findByEmailForAuth(dto.email);
    if (existingUser) {
      throw new BadRequestException('Email já está em uso');
    }

    if (dto.cnpj) {
      const existingCompany = await this.prisma.company.findUnique({
        where: { cnpj: dto.cnpj },
      });
      if (existingCompany) throw new BadRequestException('CNPJ já cadastrado');
    }

    const hashedPassword = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const { companyName, cnpj, ...userData } = dto;

    // Company, default warehouse, default roles and the admin user are created atomically:
    // a failure in any step leaves nothing behind.
    const user = await this.prisma.$transaction(async (tx) => {
      const company = await tx.company.create({
        data: {
          name: companyName || `${dto.firstName} ${dto.lastName} - Empresa`,
          cnpj: cnpj ?? null,
          email: dto.email,
          phone: dto.phone,
        },
      });

      await tx.warehouse.create({
        data: {
          name: 'Estoque Principal',
          code: 'MAIN',
          companyId: company.id,
        },
      });

      await tx.role.createMany({ data: defaultRolesData(company.id) });
      const adminRole = await tx.role.findUniqueOrThrow({
        where: { companyId_name: { companyId: company.id, name: ADMIN_ROLE_NAME } },
      });

      return tx.user.create({
        data: {
          ...userData,
          password: hashedPassword,
          companyId: company.id,
          roles: { create: { roleId: adminRole.id } },
        },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          companyId: true,
          createdAt: true,
        },
      });
    });

    return user;
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, isActive: true, deletedAt: null },
      select: { id: true, password: true },
    });
    if (!user) throw new UnauthorizedException('Token inválido');

    const matches = await bcrypt.compare(dto.currentPassword, user.password);
    if (!matches) throw new BadRequestException('Senha atual incorreta');

    await this.prisma.user.update({
      where: { id: user.id },
      data: { password: await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS) },
    });
  }

  async refreshToken(refreshToken: string) {
    let payload: JwtPayload;
    try {
      payload = this.jwtService.verify<JwtPayload>(refreshToken, {
        secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Token inválido');
    }

    const user = await this.usersService.findActiveForAuth(payload.sub);
    if (!user) throw new UnauthorizedException('Token inválido');

    return this.issueTokens({
      sub: user.id,
      email: user.email,
      companyId: user.companyId,
    });
  }

  private issueTokens(payload: JwtPayload) {
    return {
      accessToken: this.jwtService.sign(payload),
      refreshToken: this.jwtService.sign(payload, {
        secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
        expiresIn: this.configService.get<string>(
          'JWT_REFRESH_EXPIRES_IN',
          '7d'
        ),
      }),
    };
  }

  private async registerFailedLogin(userId: string, previousFailures: number) {
    const failedLogins = previousFailures + 1;
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        failedLogins,
        ...(failedLogins >= MAX_FAILED_LOGINS && {
          lockedUntil: new Date(Date.now() + LOCK_TIME_MS),
        }),
      },
    });
  }
}
