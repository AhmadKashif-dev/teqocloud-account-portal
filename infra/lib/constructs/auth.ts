import { Duration, RemovalPolicy } from 'aws-cdk-lib';
import {
  AccountRecovery,
  FeaturePlan,
  UserPool,
  UserPoolClient,
  VerificationEmailStyle,
} from 'aws-cdk-lib/aws-cognito';
import { Construct } from 'constructs';

/**
 * Identity: a Cognito User Pool where users sign in with their email, plus an app client
 * for the SPA. The password policy must match backend/src/lib/validation.ts.
 */
export class Auth extends Construct {
  readonly userPool: UserPool;
  readonly webClient: UserPoolClient;

  constructor(scope: Construct, id: string) {
    super(scope, id);

    this.userPool = new UserPool(this, 'UserPool', {
      featurePlan: FeaturePlan.LITE,
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      // Cognito emails a code that must be confirmed before the first login.
      autoVerify: { email: true },
      userVerification: {
        emailStyle: VerificationEmailStyle.CODE,
        emailSubject: 'Your TeqoCloud Account Portal verification code',
        emailBody: 'Your verification code is {####}',
      },
      // Email is read-only in the app (email changes are out of scope).
      standardAttributes: { email: { required: true, mutable: false } },
      passwordPolicy: {
        minLength: 8,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: true,
      },
      accountRecovery: AccountRecovery.EMAIL_ONLY,
      removalPolicy: RemovalPolicy.DESTROY,
    });

    this.webClient = this.userPool.addClient('WebClient', {
      // A browser cannot keep a secret, so the SPA client has none.
      generateSecret: false,
      // USER_PASSWORD_AUTH: the SPA sends email + password over TLS to Cognito only.
      // Refresh tokens are always allowed for app clients.
      authFlows: { userPassword: true },
      // Login answers "incorrect email or password" without revealing which one.
      preventUserExistenceErrors: true,
      accessTokenValidity: Duration.hours(1),
      idTokenValidity: Duration.hours(1),
      refreshTokenValidity: Duration.days(7),
      enableTokenRevocation: true,
    });
  }
}
