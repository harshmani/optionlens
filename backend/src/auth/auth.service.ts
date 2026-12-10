import {
  ConflictException,
  Injectable,
  Logger,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { CredentialsDto } from './dto/auth.dto';
import { UserEntity } from './entities/user.entity';

export const DEMO_USER_EMAIL = 'demo@optionlens.in';
export const DEMO_USER_PASSWORD = 'Demo@1234';

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    private readonly jwt: JwtService,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      const existing = await this.users.findOne({ where: { email: DEMO_USER_EMAIL } });
      if (!existing) {
        const passwordHash = await bcrypt.hash(DEMO_USER_PASSWORD, 10);
        await this.users.save(this.users.create({ email: DEMO_USER_EMAIL, passwordHash }));
        this.logger.log(`Seeded demo account: ${DEMO_USER_EMAIL}`);
      }
    } catch (error) {
      this.logger.warn(`Could not seed demo user on startup: ${(error as Error).message}`);
    }
  }

  private async issueToken(user: UserEntity) {
    const accessToken = await this.jwt.signAsync({ sub: user.id, email: user.email });
    return {
      accessToken,
      user: { id: user.id, email: user.email },
    };
  }

  async signup(dto: CredentialsDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.users.findOne({ where: { email } });
    if (existing) {
      throw new ConflictException('An account with this email already exists.');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = this.users.create({ email, passwordHash });
    try {
      await this.users.save(user);
    } catch {
      throw new ConflictException('An account with this email already exists.');
    }
    return this.issueToken(user);
  }

  async login(dto: CredentialsDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email })
      .getOne();

    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Email or password is incorrect.');
    }
    return this.issueToken(user);
  }

  async me(userId: string) {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('User account no longer exists.');
    }
    return { id: user.id, email: user.email };
  }
}
