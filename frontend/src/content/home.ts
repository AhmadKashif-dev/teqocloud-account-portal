/** Content for the Home page. The articles are sample content for the demo, not real news. */

export const ABOUT = {
  name: 'Kashif Ahmad',
  role: 'Full-stack engineer',
  experience: '5+ years',
  summary:
    'I build web products end to end with TypeScript, from React and Next.js front ends to Node.js services backed by PostgreSQL and Prisma. This portal is a serverless take on account management on AWS, built with Cognito, Lambda, DynamoDB and CDK.',
  skills: [
    'TypeScript',
    'Node.js',
    'React',
    'Next.js',
    'PostgreSQL',
    'Prisma',
    'AWS Lambda',
    'Cognito',
    'DynamoDB',
    'AWS CDK',
  ],
};

export interface Article {
  id: string;
  title: string;
  category: 'AI' | 'Cloud' | 'Security' | 'Engineering';
  readMinutes: number;
  summary: string;
}

export const ARTICLES: Article[] = [
  {
    id: 'llm-basics',
    title: 'How large language models generate text',
    category: 'AI',
    readMinutes: 6,
    summary:
      'A language model predicts the next token from everything before it. Repeat that thousands of times and you get paragraphs, code and answers, which is why prompts and context matter so much.',
  },
  {
    id: 'ai-agents',
    title: 'From chatbots to agents',
    category: 'AI',
    readMinutes: 5,
    summary:
      'Agents pair a model with tools such as search, code execution and APIs, plus a loop that plans, acts and checks results. Good guardrails and clear permissions are what make them safe to use.',
  },
  {
    id: 'rag',
    title: 'Retrieval-augmented generation in plain words',
    category: 'AI',
    readMinutes: 4,
    summary:
      'Instead of relying only on what a model memorised, RAG looks up relevant documents first and hands them to the model, so answers can cite fresh, private or domain-specific information.',
  },
  {
    id: 'serverless',
    title: 'Why serverless suits small products',
    category: 'Cloud',
    readMinutes: 4,
    summary:
      'Pay-per-request compute and managed databases remove idle servers from the bill. The trade-offs are cold starts and per-service limits, which are easy to design around for most web apps.',
  },
  {
    id: 'oidc-ci',
    title: 'Keyless deployments with OIDC',
    category: 'Security',
    readMinutes: 3,
    summary:
      'CI systems can exchange short-lived identity tokens for temporary cloud credentials, so pipelines never hold long-lived access keys that could leak.',
  },
  {
    id: 'testing-ai',
    title: 'Testing software that uses AI',
    category: 'Engineering',
    readMinutes: 5,
    summary:
      'Model output varies, so tests focus on contracts: schemas, safety checks and evaluation sets with expected behaviour, rather than exact strings.',
  },
];

export const TRENDING = [
  'Agents',
  'Multimodal models',
  'Edge AI',
  'Vector search',
  'Serverless',
  'Zero trust',
  'WebAssembly',
];
