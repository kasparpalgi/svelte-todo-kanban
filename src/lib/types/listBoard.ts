import type {
	BoardFields,
	BoardInvitationFields,
	BoardMemberFields
} from '$lib/types/models';

export interface ListBoardStoreResult<T = any> {
	success: boolean;
	message: string;
	data?: T;
	/** Set when the failure is a free-plan limit that triggered the upgrade dialog. */
	upsell?: boolean;
}

export interface BoardStoreResultGeneric<T = void> {
	success: boolean;
	message: string;
	data?: T;
	/** Set when the failure is a free-plan limit that triggered the upgrade dialog. */
	upsell?: boolean;
}

export interface GithubRepoSelectorProps {
	open: boolean;
	currentRepo?: string | null;
	onSelect: (repo: string | null) => void;
}

export interface MembersProps {
	board: BoardFields;
	open: boolean;
	onClose: () => void;
}

export interface VisibilityProps {
	board: BoardFields;
	open: boolean;
	onClose: () => void;
}

export interface CustomizeProps {
	board: BoardFields;
	open: boolean;
	onClose: () => void;
}

export interface BoardMembersState {
	members: BoardMemberFields[];
	invitations: BoardInvitationFields[];
	loading: boolean;
	error: string | null;
}
