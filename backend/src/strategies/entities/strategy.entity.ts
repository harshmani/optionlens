import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { UserEntity } from '../../auth/entities/user.entity';
import { StrategyLegEntity } from './strategy-leg.entity';

@Entity('strategies')
export class StrategyEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => UserEntity, (user) => user.strategies, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: UserEntity;

  @Column({ type: 'varchar', length: 80 })
  name: string;

  @Column({ name: 'chain_snapshot_id', type: 'varchar', length: 64 })
  chainSnapshotId: string;

  @Column({ type: 'varchar', length: 32 })
  symbol: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @OneToMany(() => StrategyLegEntity, (leg) => leg.strategy, {
    cascade: true,
    eager: true,
  })
  legs: StrategyLegEntity[];
}
