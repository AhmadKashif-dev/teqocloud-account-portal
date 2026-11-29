#!/usr/bin/env node
import { App } from 'aws-cdk-lib';
import { CiStack } from '../lib/ci-stack.js';
import { PortalStack } from '../lib/portal-stack.js';

const app = new App();

// Account and region come from the AWS credentials used to run `cdk` (a profile locally,
// the OIDC role in GitHub Actions).
const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION ?? 'eu-west-1',
};

// The application: deployed by `npm run deploy` and by the GitHub Actions workflow.
new PortalStack(app, 'TeqoPortal', { env });

// CI access for GitHub Actions: deployed once by hand with `npm run ci:deploy`.
new CiStack(app, 'TeqoPortalCi', {
  env,
  githubRepository:
    app.node.tryGetContext('githubRepository') ?? 'AhmadKashif-dev/teqocloud-account-portal',
});
