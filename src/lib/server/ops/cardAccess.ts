/** @file src/lib/server/ops/cardAccess.ts */
// The card row the access check reads (ops/d1/cardAccess.ts finds it and the caller's role).
import type { GetCardAccessQuery } from '$lib/graphql/generated/graphql';

export type Card = NonNullable<GetCardAccessQuery['todos_by_pk']>;
