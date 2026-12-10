import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, ValueTransformer } from 'typeorm';
import { StrategyEntity } from './strategy.entity';

const numericTransformer: ValueTransformer = {
  to: (value: number): number => value,
  from: (value: string | number): number => (typeof value === 'string' ? parseFloat(value) : value),
};

@Entity('strategy_legs')
export class StrategyLegEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'strategy_id', type: 'uuid' })
  strategyId: string;

  @ManyToOne(() => StrategyEntity, (strategy) => strategy.legs, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'strategy_id' })
  strategy: StrategyEntity;

  @Column({ name: 'leg_order', type: 'int' })
  legOrder: number;

  @Column({ type: 'varchar', length: 4 })
  side: 'BUY' | 'SELL';

  @Column({ type: 'varchar', length: 2 })
  type: 'CE' | 'PE';

  @Column({ type: 'numeric', precision: 12, scale: 2, transformer: numericTransformer })
  strike: number;

  @Column({ type: 'varchar', length: 10 })
  expiry: string;

  @Column({ type: 'int' })
  lots: number;

  @Column({ type: 'numeric', precision: 12, scale: 2, transformer: numericTransformer })
  ltp: number;
}
