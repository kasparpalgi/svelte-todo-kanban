import type { TodoFields } from '$lib/types/models';

export interface CardCommentsProps {
	todo: TodoFields;
	lang: string;
	/** Viewers may delete only their own comments (#239). */
	readOnly?: boolean;
}
