/**
 * Fake, non-secret values so the AWS SDK never looks for real credentials in tests.
 * DynamoDB Local accepts any key; mocked clients never send a request.
 */
export const TEST_AWS_ENV = {
  AWS_REGION: 'eu-west-1',
  AWS_ACCESS_KEY_ID: 'test',
  AWS_SECRET_ACCESS_KEY: 'test',
} as const;

export function applyTestAwsEnv(): void {
  Object.assign(process.env, TEST_AWS_ENV);
}
