#!/usr/bin/env node
import { App } from 'aws-cdk-lib';
import { PortalStack } from '../lib/portal-stack.js';

const app = new App();

// Account and region come from the AWS profile used to run `cdk` (AWS_PROFILE).
new PortalStack(app, 'TeqoPortal', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION ?? 'eu-west-1',
  },
});
