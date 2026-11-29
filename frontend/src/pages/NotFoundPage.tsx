import { Button } from '@/components/ui/button';
import { Link } from 'react-router';
import { PageCard } from '../components/PageCard';
import { usePageTitle } from '../components/usePageTitle';

export function NotFoundPage() {
  usePageTitle('Page not found');
  return (
    <PageCard title="Page not found" description="The page you were looking for doesn't exist.">
      <Button asChild className="justify-self-start">
        <Link to="/profile">Go to your profile</Link>
      </Button>
    </PageCard>
  );
}
