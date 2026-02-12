type Plan = 'free_user' | 'pro_user' | 'ent_user';

type PredefinedLimit = 'predefined10' | 'predefined20' | 'predefined30';

type JWTPayload = {
	plan: Plan;
	id: string;
};

type RateLimitResult = {
	success: boolean;
	limit_remaining?: number;
	limit_reset?: number;
};
