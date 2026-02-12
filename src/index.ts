import { jwtVerify } from 'jose';
import { WorkerEntrypoint } from 'cloudflare:workers';

export default class RateLimiter extends WorkerEntrypoint {
	private SECRET_ENCODER = new TextEncoder();

	async verify(jwt: string): Promise<Response> {
		if (!this.env.SECRET_KEY) {
			return this.createErrorResponse('Missing SECRET_KEY configuration', 500);
		}

		if (!this.env.KV) {
			return this.createErrorResponse('Missing KV namespace configuration', 500);
		}

		const secret = this.SECRET_ENCODER.encode(this.env.SECRET_KEY);
		const payloadOrError = await this.verifyJwt(jwt, secret);

		if (payloadOrError instanceof Response) {
			return payloadOrError;
		}

		const limitResultOrError = await this.checkRateLimits(payloadOrError, this.env);

		if (limitResultOrError instanceof Response) {
			return limitResultOrError;
		}

		return Response.json({
			id: payloadOrError.id,
			plan: payloadOrError.plan,
			...limitResultOrError,
		});
	}
	private async checkRateLimits(payload: JWTPayload, env: Env): Promise<Response | RateLimitResult> {
		const planLimiter = env[payload.plan];
		const planResult = await planLimiter.limit({ key: payload.id });

		if (!planResult.success) {
			return this.createErrorResponse(`Rate limit exceeded for plan: ${payload.plan}`, 429);
		}

		const predefinedLimit = (await env.KV.get(payload.id)) as string | null;

		if (
			(predefinedLimit && predefinedLimit === 'predefined10') ||
			predefinedLimit === 'predefined20' ||
			predefinedLimit === 'predefined30'
		) {
			const predefinedLimiter = env[predefinedLimit];
			const predefinedResult = await predefinedLimiter.limit({ key: payload.id });

			if (!predefinedResult.success) {
				return this.createErrorResponse(`Rate limit exceeded for preset: ${predefinedLimit}`, 429);
			}

			return predefinedResult;
		}

		return planResult;
	}
	private async verifyJwt(jwt: string, secret: Uint8Array): Promise<Response | JWTPayload> {
		try {
			const { payload } = await jwtVerify<JWTPayload>(jwt, secret);
			return payload;
		} catch (error) {
			return this.createErrorResponse('Invalid JWT token', 400);
		}
	}
	private createErrorResponse(message: string, status: number): Response {
		return new Response(JSON.stringify({ error: message }), {
			status,
			headers: { 'Content-Type': 'application/json' },
		});
	}
	fetch(request: Request): Response | Promise<Response> {
		return new Response('Not found', { status: 404 });
	}
}
