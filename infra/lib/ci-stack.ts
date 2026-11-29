import { CfnOutput, Duration, Stack, type StackProps } from 'aws-cdk-lib';
import {
  Effect,
  OidcProviderNative,
  PolicyStatement,
  Role,
  WebIdentityPrincipal,
} from 'aws-cdk-lib/aws-iam';
import type { Construct } from 'constructs';

export interface CiStackProps extends StackProps {
  /** GitHub repository allowed to deploy, as "owner/name". */
  githubRepository: string;
  /**
   * The repository's OIDC subject prefix when it uses GitHub's immutable subjects, e.g.
   * "repo:owner@123/name@456". Get it with:
   *   gh api repos/<owner>/<name>/actions/oidc/customization/sub --jq .sub_claim_prefix
   * Defaults to the classic name-based prefix "repo:owner/name".
   */
  subjectPrefix?: string;
  /** Branch allowed to deploy. */
  branch?: string;
}

const GITHUB_OIDC_URL = 'https://token.actions.githubusercontent.com';

/**
 * Lets GitHub Actions deploy without any stored AWS keys.
 *
 * GitHub signs a short-lived OIDC token for each workflow run. AWS trusts GitHub as an
 * identity provider and swaps that token for temporary credentials of the deploy role,
 * but only for this repository and branch. The role itself can do one thing: assume the
 * CDK bootstrap roles, so it can deploy through CDK and nothing else.
 *
 * Deployed once by hand (`npm run ci:deploy`); after that, merges to main deploy themselves.
 */
export class CiStack extends Stack {
  constructor(scope: Construct, id: string, props: CiStackProps) {
    super(scope, id, props);
    const branch = props.branch ?? 'main';
    // Immutable subjects include the owner and repository IDs, so a renamed or re-created
    // repository with the same name can never match.
    const subject = `${props.subjectPrefix ?? `repo:${props.githubRepository}`}:ref:refs/heads/${branch}`;

    const github = new OidcProviderNative(this, 'GitHubOidcProvider', {
      url: GITHUB_OIDC_URL,
      clientIds: ['sts.amazonaws.com'],
    });

    const deployRole = new Role(this, 'GitHubDeployRole', {
      description: `Assumed by GitHub Actions in ${props.githubRepository} (${branch}) to run cdk deploy`,
      maxSessionDuration: Duration.hours(1),
      assumedBy: new WebIdentityPrincipal(github.oidcProviderArn, {
        StringEquals: {
          'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
          // Only workflow runs for pushes to this exact repository and branch.
          'token.actions.githubusercontent.com:sub': subject,
        },
      }),
    });

    // The CDK CLI does all its work through the bootstrap roles (deploy, file and image
    // publishing, lookup), so this is the only permission the CI role needs.
    deployRole.addToPolicy(
      new PolicyStatement({
        effect: Effect.ALLOW,
        actions: ['sts:AssumeRole'],
        resources: [
          `arn:aws:iam::${this.account}:role/cdk-hnb659fds-*-${this.account}-${this.region}`,
        ],
      }),
    );

    new CfnOutput(this, 'DeployRoleArn', {
      value: deployRole.roleArn,
      description: 'Set as the AWS_DEPLOY_ROLE_ARN variable in the GitHub repository',
    });
  }
}
