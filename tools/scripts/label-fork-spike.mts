import { execFileSync } from 'node:child_process';

// Labels a PR whose author forked more than `MAX_FORKS` repositories within
// any `WINDOW_HOURS` of the last `HISTORY_DAYS`.
const {
  AUTHOR = '',
  HISTORY_DAYS = '90',
  LABEL = 'spam:fork-spike',
  MAX_FORKS = '20',
  PR_NUMBER = '',
  REPO = '',
  WINDOW_HOURS = '24',
} = process.env;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const forkTimes = getForkTimes();
const hasSpike = hasForkSpike(forkTimes);

console.log(
  `${AUTHOR} forked ${forkTimes.length} repositories in the last ${HISTORY_DAYS} days.`,
);

if (hasSpike) {
  console.log(
    `${AUTHOR} forked more than the allowed ${MAX_FORKS} repositories within ${WINDOW_HOURS} hours, adding "${LABEL}".`,
  );

  addLabel();
}

// Returns when each of the author's forks from the last `HISTORY_DAYS` was
// created, newest first.
function getForkTimes(): number[] {
  const historyMs = Number(HISTORY_DAYS) * DAY_MS;
  const since = new Date(Date.now() - historyMs).toISOString();

  const FORKS_QUERY = `
    query ($login: String!, $endCursor: String) {
      user(login: $login) {
        repositories(
          first: 100
          after: $endCursor
          isFork: true
          orderBy: { field: CREATED_AT, direction: DESC }
        ) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            createdAt
          }
        }
      }
    }
  `;

  const output = execFileSync(
    'gh',
    [
      'api',
      'graphql',
      '--paginate',
      '--jq',
      `.data.user.repositories.nodes[].createdAt | select(. >= "${since}")`,
      '-F',
      `login=${AUTHOR}`,
      '-f',
      `query=${FORKS_QUERY}`,
    ],
    { encoding: 'utf8' },
  );

  return output
    .split('\n')
    .filter(Boolean)
    .map(createdAt => Date.parse(createdAt));
}

// Expects `forkTimes` newest first.
function hasForkSpike(forkTimes: number[]): boolean {
  const maxForks = Number(MAX_FORKS);
  const windowMs = Number(WINDOW_HOURS) * HOUR_MS;

  return forkTimes.some(
    (time, i) => time - forkTimes[i + maxForks] <= windowMs,
  );
}

function addLabel(): void {
  execFileSync('gh', [
    'api',
    `repos/${REPO}/issues/${PR_NUMBER}/labels`,
    '-f',
    `labels[]=${LABEL}`,
    '--silent',
  ]);
}
