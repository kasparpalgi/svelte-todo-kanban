/**
 * The app's own row types — what the ops return and the stores hold (#273).
 * Hand-kept now that Hasura codegen is gone; the D1 schema is `src/lib/server/db/schema`.
 */

export type UserBasic = {
	id: string;
	name?: string | null;
	username: string;
	image?: string | null;
	email?: string | null;
};

export type LabelRow = {
	id: string;
	name: string;
	color: string;
	sort_order?: number | null;
	board_id: string;
	created_at?: string | null;
	updated_at?: string | null;
};

export type ClientFields = {
	id: string;
	user_id: string;
	linked_user_id?: string | null;
	name: string;
	company_name?: string | null;
	email?: string | null;
	phone?: string | null;
	address?: string | null;
	vat_number?: string | null;
	currency: string;
	default_rate?: number | null;
	notes?: string | null;
	created_at: string;
	updated_at: string;
};

export type InvoiceCompanyFields = {
	id: string;
	user_id: string;
	name: string;
	address?: string | null;
	vat_number?: string | null;
	vat_rate: number;
	iban?: string | null;
	swift?: string | null;
	is_default: boolean;
	created_at: string;
	updated_at: string;
};

export type InvoiceFields = {
	id: string;
	user_id: string;
	client_id: string;
	board_id: string;
	company_id?: string | null;
	invoice_number: string;
	issued_date: string;
	due_date?: string | null;
	currency: string;
	hourly_rate: number;
	total_hours: number;
	total_amount: number;
	custom_fields: any;
	notes?: string | null;
	status: string;
	created_at: string;
	updated_at: string;
	client: ClientFields;
	company?: InvoiceCompanyFields | null;
	items: Array<{
		id: string;
		invoice_id: string;
		todo_id?: string | null;
		title: string;
		hours: number;
		hourly_rate: number;
		amount: number;
		created_at: string;
	}>;
};

export type TodosForInvoicing = {
	todos: Array<{
		id: string;
		title: string;
		actual_hours?: number | null;
		list_id?: string | null;
		completed_at?: string | null;
		list?: { id: string; name: string } | null;
	}>;
};

export type BoardMemberFields = {
	id: string;
	board_id: string;
	user_id: string;
	role: string;
	created_at: string;
	updated_at: string;
	user: UserBasic;
};

export type BoardMembers = { board_members: BoardMemberFields[] };

export type BoardInvitationFields = {
	id: string;
	board_id: string;
	inviter_id: string;
	invitee_email?: string | null;
	invitee_username?: string | null;
	role: string;
	status: string;
	token?: string | null;
	created_at: string;
	updated_at: string;
	expires_at: string;
	inviter: UserBasic;
	board: { id: string; name: string; alias: string };
};

export type ListFields = {
	id: string;
	name: string;
	sort_order: number;
	board_id?: string | null;
	created_at: string;
	updated_at: string;
	board?: { id: string; name: string; alias: string; sort_order: number; github?: string | null } | null;
};

export type BoardFields = {
	id: string;
	name: string;
	alias: string;
	sort_order: number;
	github?: string | null;
	is_public: boolean;
	allow_public_comments: boolean;
	settings: any;
	archived_at?: string | null;
	client_id?: string | null;
	created_at: string;
	updated_at: string;
	labels: LabelRow[];
	user: {
		id: string;
		username: string;
		email?: string | null;
		claude_plan?: string | null;
		claude_plan_monthly?: number | null;
		claude_plan_currency?: string | null;
	};
	board_members: BoardMemberFields[];
	client?: {
		id: string;
		name: string;
		company_name?: string | null;
		email?: string | null;
		currency: string;
		default_rate?: number | null;
	} | null;
};

export type CommentFields = {
	id: string;
	content: string;
	todo_id: string;
	user_id: string;
	created_at?: string | null;
	updated_at?: string | null;
	github_comment_id?: number | null;
	github_synced_at?: string | null;
	user: UserBasic;
};

export type NoteCoreFields = {
	id: string;
	board_id: string;
	user_id: string;
	parent_id?: string | null;
	title: string;
	content?: string | null;
	cover_image_url?: string | null;
	sort_order: number;
	created_at: string;
	updated_at: string;
	user: Omit<UserBasic, 'email'>;
	board: { id: string; name: string; alias: string };
	note_uploads: Array<{ id: string; url: string; created_at: string }>;
};

export type BoardExpenses = {
	expenses: Array<{
		id: string;
		amount: number;
		description?: string | null;
		created_by: string;
		board_id: string;
		created_at: string;
		updated_at: string;
		deleted_at?: string | null;
		created: Omit<UserBasic, 'email'>;
		expense_splits: Array<{
			id: string;
			user_id: string;
			amount: number;
			expense_id: string;
			user: Omit<UserBasic, 'email'>;
		}>;
		board: { id: string; name: string; alias: string };
	}>;
};

export type TodoFields = {
	id: string;
	alias: string;
	title: string;
	content_preview?: string | null;
	due_on?: string | null;
	has_time: boolean;
	sort_order: number;
	priority?: string | null;
	list_id?: string | null;
	completed_at?: string | null;
	created_at: string;
	updated_at: string;
	assigned_to?: string | null;
	github_issue_number?: number | null;
	github_issue_id?: number | null;
	github_synced_at?: string | null;
	github_url?: string | null;
	task_file_path?: string | null;
	agent_model?: string | null;
	agent_effort?: string | null;
	agent_machine?: string | null;
	agent_plan_first: boolean;
	agent_sessions?: string | null;
	min_hours?: number | null;
	max_hours?: number | null;
	actual_hours?: number | null;
	comment_hours?: string | null;
	claude_usages_aggregate: { aggregate?: { sum?: { cost_usd?: number | null } | null } | null };
	assignee?: UserBasic | null;
	assignees: Array<{ user_id: string; created_at: string; assignee: UserBasic }>;
	labels: Array<{ label: LabelRow }>;
	comments_aggregate: { aggregate?: { count: number } | null };
	uploads: Array<{ id: string; url: string; created_at: string }>;
	subscribers: Array<{ user_id: string; created_at: string; subscriber: UserBasic }>;
	list?: { id: string; name: string; sort_order: number; board?: { id: string } | null } | null;
};
