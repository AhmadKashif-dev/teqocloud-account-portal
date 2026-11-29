import { CfnOutput, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { BucketDeployment, Source } from 'aws-cdk-lib/aws-s3-deployment';
import type { Construct } from 'constructs';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Api } from './constructs/api.js';
import { Auth } from './constructs/auth.js';
import { Data } from './constructs/data.js';
import { Hosting } from './constructs/hosting.js';
import { FRONTEND_DIST } from './paths.js';

export interface PortalStackProps extends StackProps {
  /** Built SPA to upload. Defaults to frontend/dist (run `npm run build` first). */
  frontendDistPath?: string;
  /** Extra CORS origins, e.g. the Vite dev server. */
  devOrigins?: string[];
}

/** The whole portal in one stack, so one command deploys it and one destroys it. */
export class PortalStack extends Stack {
  constructor(scope: Construct, id: string, props: PortalStackProps = {}) {
    super(scope, id, props);

    const frontendDist = props.frontendDistPath ?? FRONTEND_DIST;
    if (!existsSync(join(frontendDist, 'index.html'))) {
      throw new Error(
        `No frontend build found at ${frontendDist}. Run "npm run build" (or "npm run deploy", which builds first).`,
      );
    }

    const data = new Data(this, 'Data');
    const auth = new Auth(this, 'Auth');
    const hosting = new Hosting(this, 'Hosting');
    const api = new Api(this, 'Api', {
      userPool: auth.userPool,
      webClient: auth.webClient,
      profiles: data.profiles,
      allowedOrigins: [hosting.siteUrl, ...(props.devOrigins ?? ['http://localhost:5173'])],
    });

    // Runtime configuration for the SPA, generated from the deployed resources, so no
    // environment-specific values are baked into the JavaScript bundle.
    const runtimeConfig = {
      region: this.region,
      apiUrl: api.httpApi.apiEndpoint,
      userPoolId: auth.userPool.userPoolId,
      userPoolClientId: auth.webClient.userPoolClientId,
    };

    new BucketDeployment(this, 'DeploySite', {
      sources: [Source.asset(frontendDist), Source.jsonData('config.json', runtimeConfig)],
      destinationBucket: hosting.bucket,
      distribution: hosting.distribution,
      distributionPaths: ['/*'],
      memoryLimit: 256,
      // By default CDK gives this helper Lambda a log group that is *retained* on destroy;
      // ours is deleted with the stack, so `npm run destroy` leaves nothing behind.
      logGroup: new LogGroup(this, 'DeploySiteLogs', {
        retention: RetentionDays.ONE_WEEK,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
    });

    new CfnOutput(this, 'SiteUrl', { value: hosting.siteUrl });
    new CfnOutput(this, 'ApiUrl', { value: api.httpApi.apiEndpoint });
    new CfnOutput(this, 'Region', { value: this.region });
    new CfnOutput(this, 'UserPoolId', { value: auth.userPool.userPoolId });
    new CfnOutput(this, 'UserPoolClientId', { value: auth.webClient.userPoolClientId });
    new CfnOutput(this, 'ProfilesTableName', { value: data.profiles.tableName });
  }
}
