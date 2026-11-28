/** A user's profile as stored in DynamoDB. The partition key is the Cognito `sub`. */
export interface Profile {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  createdAt: string;
  updatedAt: string;
}

/** What the API returns: the stored profile without the internal key. */
export type ProfileView = Omit<Profile, 'userId'>;

export function toProfileView(profile: Profile): ProfileView {
  const { userId: _userId, ...view } = profile;
  return view;
}
