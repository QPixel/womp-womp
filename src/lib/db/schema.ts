import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const Womps = sqliteTable(
	'Womps',
	{
		last_updated: integer('last_updated', { mode: 'timestamp' })
			.notNull()
			.default(sql`CURRENT_TIMESTAMP`),
		last_updated_str: text('last_updated_str').notNull().default(''),
		id: integer('id').notNull().primaryKey(),
		updated_by: integer('updated_by').notNull().default(0),
		quarter_id: text('quarter_id').notNull().default('24-Q1')
	},
	(table) => ({
		quarterLastUpdatedIdx: index('idx_womps_quarter_last_updated').on(
			table.quarter_id,
			table.last_updated,
			table.id,
			table.updated_by
		),
		quarterUpdatedByIdx: index('idx_womps_quarter_updated_by').on(
			table.quarter_id,
			table.updated_by
		)
	})
);
