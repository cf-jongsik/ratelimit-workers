# Rate Limit Workers

A Cloudflare Workers service that provides JWT-based rate limiting with support for multiple user tiers and custom rate limit overrides. This service is designed to be used as a backend for rate limit verification in distributed systems.

## Overview

`ratelimit-workers` is a Worker Entrypoint service that validates JWT tokens and enforces rate limits based on user plans and custom overrides. It integrates with Cloudflare's native rate limiting API and KV storage for flexible, scalable rate limiting across your applications.

## Features

- **JWT Verification**: Validates JWT tokens with HS256 algorithm using a shared secret
- **Multi-Tier Rate Limiting**: Support for three subscription tiers with different limits
  - Free User: 100 requests/minute
  - Pro User: 200 requests/minute
  - Enterprise User: 300 requests/minute

- **Custom Rate Limit Overrides**: Apply predefined rate limits (10, 20, 30 req/min) stored in Cloudflare KV
- **Hierarchical Limits**: Plan limits are checked first; custom overrides take precedence if configured
- **KV Integration**: Stores and retrieves custom rate limit configurations with TTL support
- **Comprehensive Error Handling**: Clear error messages for invalid tokens, missing configuration, and rate limit violations

## Tech Stack

- **Runtime**: Cloudflare Workers
- **Language**: TypeScript 5.9.3
- **Authentication**: JWT (jose 6.1.3)
- **Storage**: Cloudflare KV Namespace
- **Rate Limiting**: Cloudflare Rate Limiting API

## Project Structure

```
src/
├── index.ts          # Main Worker Entrypoint with rate limiting logic
└── tyeps.d.ts        # TypeScript type definitions
```

## Setup & Installation

### Prerequisites

- Node.js 18+
- pnpm (or npm/yarn)
- Cloudflare account with Workers enabled
- Wrangler CLI configured

### Installation

1. Clone the repository:

```bash
git clone <repo-url>
cd ratelimit-workers
```

2. Install dependencies:

```bash
pnpm install
```

3. Configure environment variables in `.env`:

```env
SECRET_KEY=your_secret_key_here
```

4. Update `wrangler.jsonc` with your Cloudflare credentials:
   - Set the KV namespace ID
   - Configure rate limit namespaces (already predefined)

## Development

### Local Development

Run the development server:

```bash
pnpm run dev
```

or

```bash
pnpm run start
```

The service will be available at `http://localhost:8787`

### Type Checking

Generate Cloudflare Worker types:

```bash
pnpm run cf-typegen
```

## Deployment

### Deploy to Cloudflare Workers

```bash
pnpm run deploy
```

This will deploy the service to your Cloudflare Workers account.

### Configuration

Update `wrangler.jsonc` before deployment:

- **SECRET_KEY**: JWT signing secret (use Cloudflare Secrets store in production)
- **Rate Limit Namespaces**: Predefined rate limit configurations (free_user, pro_user, ent_user, predefined10, predefined20, predefined30)
- **KV Namespace**: Cloudflare KV storage for custom overrides

## Rate Limit Configuration

The service includes six predefined rate limit configurations in `wrangler.jsonc`:

```jsonc
{
	"name": "free_user",
	"namespace_id": "1010",
	"simple": {
		"limit": 100,
		"period": 60,
	},
}
```

Each configuration specifies:

- **name**: Identifier for the rate limit (matches JWT plan field)
- **namespace_id**: Unique namespace ID for tracking
- **simple**: Simple rate limit rule with limit (requests) and period (seconds)

## API Reference

### Service Method: `verify(jwt: string)`

Verifies a JWT token and checks rate limits.

**Parameters:**

- `jwt` (string): JWT token signed with the SECRET_KEY

**JWT Payload Structure:**

```typescript
{
  plan: 'free_user' | 'pro_user' | 'ent_user',
  id: string,
  iat?: number,
  exp?: number
}
```

**Success Response (200):**

```json
{
	"id": "user123",
	"plan": "free_user",
	"success": true,
	"limit_remaining": 99,
	"limit_reset": 1676000000
}
```

**Error Responses:**

- **400 Bad Request**: Invalid JWT token

```json
{
	"error": "Invalid JWT token"
}
```

- **429 Too Many Requests**: Rate limit exceeded

```json
{
	"error": "Rate limit exceeded for plan: free_user"
}
```

- **500 Internal Server Error**: Missing configuration

```json
{
	"error": "Missing SECRET_KEY configuration"
}
```

## How It Works

1. **Token Reception**: Service receives a JWT token via the `verify()` method
2. **JWT Validation**: Token is verified using the SECRET_KEY and HS256 algorithm
3. **Plan Limit Check**: User's plan-based rate limit is checked using Cloudflare's rate limiting API
4. **Custom Override Check**: KV storage is queried for custom rate limit overrides
5. **Override Application**: If a custom override exists, it's checked against the rate limit
6. **Response**: Returns success with remaining quota or 429 if limit exceeded

## Type Definitions

### JWTPayload

```typescript
type JWTPayload = {
	plan: Plan;
	id: string;
};
```

### Plan

```typescript
type Plan = 'free_user' | 'pro_user' | 'ent_user';
```

### PredefinedLimit

```typescript
type PredefinedLimit = 'predefined10' | 'predefined20' | 'predefined30';
```

### RateLimitResult

```typescript
type RateLimitResult = {
	success: boolean;
	limit_remaining?: number;
	limit_reset?: number;
};
```

## Integration with ratelimit-demo

This service is designed to work with the `ratelimit-demo` frontend application:

1. The demo app generates JWT tokens with user plan and ID
2. Tokens are sent to this service for verification
3. The service enforces rate limits and returns results
4. The demo app displays the results to the user

**Service Binding in ratelimit-demo:**

```jsonc
"services": [
  {
    "binding": "RATELIMITER",
    "service": "ratelimit-workers"
  }
]
```

## Environment Variables

- `SECRET_KEY`: JWT signing secret (required) - must match the secret used to sign tokens

## Troubleshooting

### Invalid JWT Token Error

Ensure:

- The JWT is properly formatted
- The SECRET_KEY matches the key used to sign the token
- The token hasn't expired (check `exp` claim if present)

### Rate Limit Exceeded

This is expected behavior when:

- User exceeds their plan's rate limit
- A custom override is applied and exceeded
- The rate limit window hasn't reset (60 seconds)

### Missing Configuration Errors

Verify:

- `SECRET_KEY` environment variable is set
- KV namespace is configured in `wrangler.jsonc`
- Rate limit namespaces are defined in `wrangler.jsonc`

### KV Not Available

Check:

- KV namespace ID is correct in `wrangler.jsonc`
- The namespace exists in your Cloudflare account
- The service has proper permissions to access KV

## Testing

### Manual Testing with curl

```bash
# Generate a JWT token (requires jose library)
JWT_TOKEN="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."

# Call the verify method
curl -X POST http://localhost:8787 \
  -H "Content-Type: application/json" \
  -d '{"jwt":"'$JWT_TOKEN'"}'
```

### Testing with ratelimit-demo

1. Deploy this service
2. Update `ratelimit-demo` to bind to this service
3. Use the demo UI to test rate limiting

## Performance Considerations

- **JWT Verification**: Synchronous operation, minimal overhead
- **Rate Limit Checks**: Uses Cloudflare's native rate limiting (highly optimized)
- **KV Lookups**: Asynchronous, cached by Cloudflare edge
- **Latency**: Typically <10ms per request

## Security Best Practices

1. **Secret Management**: Use Cloudflare Secrets store instead of environment variables in production
2. **Token Expiration**: Set appropriate `exp` claims in JWT tokens
3. **HTTPS Only**: Always use HTTPS when transmitting tokens
4. **Rate Limit Tuning**: Adjust limits based on your application's needs

## Related Projects

- **ratelimit-demo**: Frontend application for testing and demonstrating rate limiting

## License

MIT
