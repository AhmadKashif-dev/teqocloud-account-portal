import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { beforeAll, describe, expect, it } from 'vitest';
import { CiStack } from '../lib/ci-stack.js';

let template: Template;

beforeAll(() => {
  const stack = new CiStack(new App(), 'TestCi', {
    env: { account: '123456789012', region: 'eu-west-1' },
    githubRepository: 'example-org/example-repo',
  });
  template = Template.fromStack(stack);
});

describe('CiStack', () => {
  it('trusts GitHub Actions as an OIDC identity provider for STS', () => {
    template.hasResourceProperties('AWS::IAM::OIDCProvider', {
      Url: 'https://token.actions.githubusercontent.com',
      ClientIdList: ['sts.amazonaws.com'],
    });
  });

  it('lets only main-branch runs of the configured repository assume the deploy role', () => {
    template.hasResourceProperties('AWS::IAM::Role', {
      MaxSessionDuration: 3600,
      AssumeRolePolicyDocument: {
        Statement: [
          Match.objectLike({
            Action: 'sts:AssumeRoleWithWebIdentity',
            Condition: {
              StringEquals: {
                'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
                'token.actions.githubusercontent.com:sub':
                  'repo:example-org/example-repo:ref:refs/heads/main',
              },
            },
          }),
        ],
      },
    });
  });

  it('allows the role nothing but assuming the CDK bootstrap roles', () => {
    const policies = Object.values(template.findResources('AWS::IAM::Policy'));
    expect(policies).toHaveLength(1);
    expect(policies[0]!.Properties.PolicyDocument.Statement).toEqual([
      {
        Effect: 'Allow',
        Action: 'sts:AssumeRole',
        Resource: 'arn:aws:iam::123456789012:role/cdk-hnb659fds-*-123456789012-eu-west-1',
      },
    ]);
  });

  it('supports GitHub immutable subjects (owner and repository IDs)', () => {
    const stack = new CiStack(new App(), 'TestCiImmutable', {
      env: { account: '123456789012', region: 'eu-west-1' },
      githubRepository: 'example-org/example-repo',
      subjectPrefix: 'repo:example-org@111/example-repo@222',
    });
    Template.fromStack(stack).hasResourceProperties('AWS::IAM::Role', {
      AssumeRolePolicyDocument: {
        Statement: [
          Match.objectLike({
            Condition: {
              StringEquals: Match.objectLike({
                'token.actions.githubusercontent.com:sub':
                  'repo:example-org@111/example-repo@222:ref:refs/heads/main',
              }),
            },
          }),
        ],
      },
    });
  });

  it('outputs the role ARN for the GitHub repository variable', () => {
    expect(Object.keys(template.findOutputs('*'))).toContain('DeployRoleArn');
  });
});
