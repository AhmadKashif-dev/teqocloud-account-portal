import { Duration, RemovalPolicy } from 'aws-cdk-lib';
import { CfnStage, CorsHttpMethod, HttpApi, HttpMethod } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpUserPoolAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import type { UserPool, UserPoolClient } from 'aws-cdk-lib/aws-cognito';
import type { TableV2 } from 'aws-cdk-lib/aws-dynamodb';
import { Architecture, Runtime } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { Construct } from 'constructs';
import { join } from 'node:path';
import { BACKEND_HANDLERS, LOCK_FILE, REPO_ROOT } from '../paths.js';

export interface ApiProps {
  userPool: UserPool;
  webClient: UserPoolClient;
  profiles: TableV2;
  /** Browser origins allowed by CORS, e.g. the CloudFront URL and the local dev server. */
  allowedOrigins: string[];
}

/**
 * HTTP API with three Lambda routes:
 *   POST /register  public       - creates the Cognito user + profile (with rollback)
 *   GET  /profile   JWT required - reads the caller's profile
 *   PUT  /profile   JWT required - updates the caller's profile
 * Each function gets only the permissions it needs.
 */
export class Api extends Construct {
  readonly httpApi: HttpApi;

  constructor(scope: Construct, id: string, props: ApiProps) {
    super(scope, id);
    const { userPool, webClient, profiles } = props;

    const environment = {
      TABLE_NAME: profiles.tableName,
      USER_POOL_ID: userPool.userPoolId,
      USER_POOL_CLIENT_ID: webClient.userPoolClientId,
      NODE_OPTIONS: '--enable-source-maps',
    };

    const register = this.lambda('RegisterFunction', 'register.ts', environment);
    profiles.grant(register, 'dynamodb:PutItem');
    // Only needed to roll back a sign-up whose profile write failed.
    userPool.grant(register, 'cognito-idp:AdminDeleteUser');

    const getProfile = this.lambda('GetProfileFunction', 'get-profile.ts', environment);
    profiles.grant(getProfile, 'dynamodb:GetItem');

    const updateProfile = this.lambda('UpdateProfileFunction', 'update-profile.ts', environment);
    profiles.grant(updateProfile, 'dynamodb:UpdateItem');

    this.httpApi = new HttpApi(this, 'HttpApi', {
      description: 'TeqoCloud Account Portal API',
      corsPreflight: {
        allowOrigins: props.allowedOrigins,
        allowMethods: [CorsHttpMethod.GET, CorsHttpMethod.POST, CorsHttpMethod.PUT],
        allowHeaders: ['authorization', 'content-type'],
        maxAge: Duration.hours(1),
      },
    });

    // Rate limits on the default stage, mainly to protect the public /register route.
    const stage = this.httpApi.defaultStage?.node.defaultChild as CfnStage;
    stage.defaultRouteSettings = { throttlingRateLimit: 10, throttlingBurstLimit: 20 };

    // API Gateway verifies the Cognito access token (signature, expiry, issuer, client id)
    // before the Lambda runs. Invalid or expired tokens get a 401 without invoking code.
    const authorizer = new HttpUserPoolAuthorizer('CognitoAuthorizer', userPool, {
      userPoolClients: [webClient],
    });

    this.httpApi.addRoutes({
      path: '/register',
      methods: [HttpMethod.POST],
      integration: new HttpLambdaIntegration('RegisterIntegration', register),
    });
    this.httpApi.addRoutes({
      path: '/profile',
      methods: [HttpMethod.GET],
      integration: new HttpLambdaIntegration('GetProfileIntegration', getProfile),
      authorizer,
    });
    this.httpApi.addRoutes({
      path: '/profile',
      methods: [HttpMethod.PUT],
      integration: new HttpLambdaIntegration('UpdateProfileIntegration', updateProfile),
      authorizer,
    });
  }

  /** A TypeScript handler bundled by esbuild into one small file. */
  private lambda(id: string, entryFile: string, environment: Record<string, string>) {
    return new NodejsFunction(this, id, {
      entry: join(BACKEND_HANDLERS, entryFile),
      handler: 'handler',
      runtime: Runtime.NODEJS_26_X,
      architecture: Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.seconds(10),
      environment,
      projectRoot: REPO_ROOT,
      depsLockFilePath: LOCK_FILE,
      bundling: {
        format: OutputFormat.CJS,
        minify: true,
        sourceMap: true,
        // The AWS SDK v3 ships with the Lambda runtime, so it is not bundled.
        externalModules: ['@aws-sdk/*'],
      },
      logGroup: new LogGroup(this, `${id}Logs`, {
        retention: RetentionDays.ONE_WEEK,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
    });
  }
}
