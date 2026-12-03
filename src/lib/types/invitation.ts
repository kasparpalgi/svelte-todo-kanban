import type { BoardInvitationFields } from '$lib/types/models';

export interface InvitationsState {
	myInvitations: BoardInvitationFields[];
	loading: boolean;
	error: string | null;
	initialized: boolean;
}

export interface StoreResult {
	success: boolean;
	message: string;
}