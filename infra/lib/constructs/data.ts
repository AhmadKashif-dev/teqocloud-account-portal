import { RemovalPolicy } from 'aws-cdk-lib';
import { AttributeType, TableV2 } from 'aws-cdk-lib/aws-dynamodb';
import { Construct } from 'constructs';

/**
 * Profile storage. One item per user, partition key `userId` = the Cognito `sub`.
 * Only profile fields are stored here; passwords and tokens never leave Cognito.
 */
export class Data extends Construct {
  readonly profiles: TableV2;

  constructor(scope: Construct, id: string) {
    super(scope, id);

    this.profiles = new TableV2(this, 'ProfilesTable', {
      partitionKey: { name: 'userId', type: AttributeType.STRING },
      // On-demand billing (the TableV2 default): no capacity planning, pay per request.
      // DESTROY so `npm run destroy` leaves nothing behind. Use RETAIN for real data.
      removalPolicy: RemovalPolicy.DESTROY,
    });
  }
}
