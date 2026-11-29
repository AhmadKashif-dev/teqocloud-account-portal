import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { PortalStack } from '../lib/portal-stack.js';

let template: Template;

function synth(props: ConstructorParameters<typeof PortalStack>[2] = {}) {
  // Skip esbuild bundling: these tests check the template, not the Lambda code.
  const app = new App({ context: { 'aws:cdk:bundling-stacks': [] } });
  return new PortalStack(app, 'TestPortal', {
    env: { account: '123456789012', region: 'eu-west-1' },
    ...props,
  });
}

beforeAll(() => {
  const dist = mkdtempSync(join(tmpdir(), 'portal-dist-'));
  writeFileSync(join(dist, 'index.html'), '<!doctype html><title>test</title>');
  template = Template.fromStack(synth({ frontendDistPath: dist }));
});

describe('PortalStack', () => {
  it('refuses to synthesise without a frontend build', () => {
    expect(() => synth({ frontendDistPath: join(tmpdir(), 'does-not-exist') })).toThrow(
      /No frontend build found/,
    );
  });

  describe('data', () => {
    it('keys the profiles table by the Cognito sub, on-demand', () => {
      template.hasResourceProperties('AWS::DynamoDB::GlobalTable', {
        KeySchema: [{ AttributeName: 'userId', KeyType: 'HASH' }],
        AttributeDefinitions: [{ AttributeName: 'userId', AttributeType: 'S' }],
        BillingMode: 'PAY_PER_REQUEST',
      });
    });
  });

  describe('identity', () => {
    it('lets users sign up with email and verifies it with a code', () => {
      template.hasResourceProperties('AWS::Cognito::UserPool', {
        UsernameAttributes: ['email'],
        AutoVerifiedAttributes: ['email'],
        AdminCreateUserConfig: { AllowAdminCreateUserOnly: false },
        Policies: {
          PasswordPolicy: Match.objectLike({
            MinimumLength: 8,
            RequireLowercase: true,
            RequireUppercase: true,
            RequireNumbers: true,
            RequireSymbols: true,
          }),
        },
      });
    });

    it('gives the SPA a client without a secret', () => {
      template.hasResourceProperties('AWS::Cognito::UserPoolClient', {
        GenerateSecret: false,
        ExplicitAuthFlows: Match.arrayWith([
          'ALLOW_USER_PASSWORD_AUTH',
          'ALLOW_REFRESH_TOKEN_AUTH',
        ]),
        PreventUserExistenceErrors: 'ENABLED',
        EnableTokenRevocation: true,
      });
    });
  });

  describe('API', () => {
    it('protects the profile routes with the Cognito JWT authorizer', () => {
      template.hasResourceProperties('AWS::ApiGatewayV2::Authorizer', {
        AuthorizerType: 'JWT',
        IdentitySource: ['$request.header.Authorization'],
      });
      for (const routeKey of ['GET /profile', 'PUT /profile']) {
        template.hasResourceProperties('AWS::ApiGatewayV2::Route', {
          RouteKey: routeKey,
          AuthorizationType: 'JWT',
          AuthorizerId: Match.anyValue(),
        });
      }
    });

    it('leaves registration public', () => {
      template.hasResourceProperties('AWS::ApiGatewayV2::Route', {
        RouteKey: 'POST /register',
        AuthorizationType: 'NONE',
      });
    });

    it('throttles the API', () => {
      template.hasResourceProperties('AWS::ApiGatewayV2::Stage', {
        DefaultRouteSettings: { ThrottlingRateLimit: 10, ThrottlingBurstLimit: 20 },
      });
    });

    it('runs three Node.js LTS functions on arm64 with the table and pool configured', () => {
      const functions = template.findResources('AWS::Lambda::Function', {
        Properties: { Runtime: 'nodejs26.x', Architectures: ['arm64'] },
      });
      expect(Object.keys(functions)).toHaveLength(3);
      for (const fn of Object.values(functions)) {
        expect(Object.keys(fn.Properties.Environment.Variables).sort()).toEqual([
          'NODE_OPTIONS',
          'TABLE_NAME',
          'USER_POOL_CLIENT_ID',
          'USER_POOL_ID',
        ]);
      }
    });
  });

  describe('least-privilege IAM', () => {
    function actionsOfPolicyFor(functionLogicalIdPrefix: string): string[] {
      const policies = template.findResources('AWS::IAM::Policy');
      const policy = Object.entries(policies).find(([id]) =>
        id.startsWith(functionLogicalIdPrefix),
      );
      expect(policy, `policy for ${functionLogicalIdPrefix}`).toBeDefined();
      return policy![1].Properties.PolicyDocument.Statement.flatMap(
        (s: { Action: string | string[] }) => (Array.isArray(s.Action) ? s.Action : [s.Action]),
      ).sort();
    }

    it('lets register only put profiles and roll back Cognito users', () => {
      expect(actionsOfPolicyFor('ApiRegisterFunction')).toEqual([
        'cognito-idp:AdminDeleteUser',
        'dynamodb:PutItem',
      ]);
    });

    it('lets get-profile only read and update-profile only update', () => {
      expect(actionsOfPolicyFor('ApiGetProfileFunction')).toEqual(['dynamodb:GetItem']);
      expect(actionsOfPolicyFor('ApiUpdateProfileFunction')).toEqual(['dynamodb:UpdateItem']);
    });
  });

  describe('hosting', () => {
    it('keeps the site bucket private and encrypted', () => {
      template.hasResourceProperties('AWS::S3::Bucket', {
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true,
        },
        BucketEncryption: Match.objectLike({}),
      });
    });

    it('serves it through CloudFront with Origin Access Control and HTTPS', () => {
      template.resourceCountIs('AWS::CloudFront::OriginAccessControl', 1);
      template.hasResourceProperties('AWS::CloudFront::Distribution', {
        DistributionConfig: Match.objectLike({
          DefaultRootObject: 'index.html',
          DefaultCacheBehavior: Match.objectLike({ ViewerProtocolPolicy: 'redirect-to-https' }),
          CustomErrorResponses: Match.arrayWith([
            Match.objectLike({
              ErrorCode: 403,
              ResponseCode: 200,
              ResponsePagePath: '/index.html',
            }),
          ]),
        }),
      });
    });

    it('restricts browser connections to the API and Cognito with a CSP', () => {
      const policies = template.findResources('AWS::CloudFront::ResponseHeadersPolicy');
      const csp = JSON.stringify(Object.values(policies)[0]);
      expect(csp).toContain('connect-src');
      expect(csp).toContain('execute-api.eu-west-1.amazonaws.com');
      expect(csp).toContain('cognito-idp.eu-west-1.amazonaws.com');
      expect(csp).toContain("frame-ancestors 'none'");
    });

    it('deploys the SPA with a generated config.json', () => {
      template.resourceCountIs('Custom::CDKBucketDeployment', 1);
    });
  });

  it('leaves nothing behind on destroy: no resource is retained', () => {
    const retained = Object.entries(
      template.toJSON().Resources as Record<string, { DeletionPolicy?: string }>,
    )
      .filter(([, resource]) => resource.DeletionPolicy && resource.DeletionPolicy !== 'Delete')
      .map(([id]) => id);
    expect(retained).toEqual([]);
  });

  it('gives every Lambda an explicit log group that is deleted with the stack', () => {
    const logGroups = Object.values(template.findResources('AWS::Logs::LogGroup'));
    // 3 API functions + the site-deployment helper.
    expect(logGroups).toHaveLength(4);
    for (const group of logGroups) expect(group.DeletionPolicy).toBe('Delete');
  });

  it('exposes the values a reviewer needs as outputs', () => {
    const outputs = Object.keys(template.findOutputs('*'));
    expect(outputs).toEqual(
      expect.arrayContaining([
        'SiteUrl',
        'ApiUrl',
        'Region',
        'UserPoolId',
        'UserPoolClientId',
        'ProfilesTableName',
      ]),
    );
  });
});
