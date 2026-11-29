import { ArrowRight, Clock, Sparkles } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useAuth } from '../auth/AuthContext';
import { usePageTitle } from '../components/usePageTitle';
import { ABOUT, ARTICLES, TRENDING } from '../content/home';

export function HomePage() {
  usePageTitle('Home');
  const { session } = useAuth();

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-12">
      <section aria-labelledby="about-heading" className="grid gap-6">
        <Card>
          <CardHeader className="gap-3">
            <Badge variant="secondary" className="w-fit">
              {ABOUT.role} · {ABOUT.experience}
            </Badge>
            <CardTitle>
              <h1 id="about-heading" className="text-3xl font-semibold tracking-tight sm:text-4xl">
                Hi, I'm {ABOUT.name}
              </h1>
            </CardTitle>
            <CardDescription className="max-w-3xl text-base">{ABOUT.summary}</CardDescription>
          </CardHeader>
          <CardContent>
            <h2 className="sr-only">Skills</h2>
            <ul className="flex flex-wrap gap-2" aria-label="Skills">
              {ABOUT.skills.map((skill) => (
                <li key={skill}>
                  <Badge variant="outline">{skill}</Badge>
                </li>
              ))}
            </ul>
          </CardContent>
          <CardFooter className="flex flex-wrap gap-3">
            {session ? (
              <Button asChild>
                <Link to="/profile">
                  Go to your profile <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild>
                  <Link to="/register">
                    Create an account <ArrowRight aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link to="/login">Log in</Link>
                </Button>
              </>
            )}
          </CardFooter>
        </Card>
      </section>

      <section aria-labelledby="tech-heading" className="grid gap-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid gap-1">
            <h2
              id="tech-heading"
              className="flex items-center gap-2 text-2xl font-semibold tracking-tight"
            >
              <Sparkles aria-hidden="true" className="size-5 text-primary" />
              AI &amp; technology
            </h2>
            <p className="text-muted-foreground">
              Short reads on the ideas shaping modern software.
            </p>
          </div>
          <Badge variant="secondary">Sample content</Badge>
        </div>

        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ARTICLES.map((article) => (
            <li key={article.id} className="flex">
              <Card className="w-full">
                <CardHeader className="gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge>{article.category}</Badge>
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock aria-hidden="true" className="size-3.5" />
                      {article.readMinutes} min read
                    </span>
                  </div>
                  <CardTitle>
                    <h3 className="text-lg leading-snug font-semibold">{article.title}</h3>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">{article.summary}</p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>

        <div className="grid gap-3">
          <h3 className="text-lg font-semibold">Trending topics</h3>
          <ul className="flex flex-wrap gap-2" aria-label="Trending topics">
            {TRENDING.map((topic) => (
              <li key={topic}>
                <Badge variant="outline">{topic}</Badge>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
