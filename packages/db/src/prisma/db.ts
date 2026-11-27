import 'dotenv/config';
import postgres, { PostgresClient } from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import type { Contract } from './contract.d.js';
import contractJson from './contract.json' with { type: 'json' };
import { NoCollectionClasses } from '@prisma/orm-postgres/orm-client';

export const contract = contractFromJson<Contract>(contractJson);

export const db: PostgresClient<Contract, NoCollectionClasses>  = postgres({
  contract,
  url: process.env['DATABASE_URL']!,
});
