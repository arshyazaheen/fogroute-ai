/**
 * Domain-separated AWS Lambda exports referenced by infrastructure/template.yaml.
 * Allows fine-grained IAM least-privilege roles & independent CloudWatch metrics per domain.
 */
export { handler as apiGatewayHandler } from './lambda.js';
export { handler as hazardsHandler } from './lambda.js';
export { handler as intelligenceHandler } from './lambda.js';
export { handler as aiHandler } from './lambda.js';
export { handler as journeysHandler } from './lambda.js';
export { handler as authHandler } from './lambda.js';
