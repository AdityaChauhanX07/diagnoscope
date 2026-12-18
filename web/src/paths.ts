export const paths = {
  mistakes: (q: number) => `/q/${q}`,
  mistake: (q: number, group: number) => `/q/${q}/mistakes/${group}`,
  check: (q: number) => `/q/${q}/check`,
  remaining: (q: number) => `/q/${q}/remaining`,
  evidence: (q: number) => `/q/${q}/evidence`,
  test: (q: number, round: number) => `/q/${q}/evidence/tests/${round}`,
  compare: (q: number) => `/q/${q}/evidence/compare`,
  accuracy: (q: number) => `/q/${q}/evidence/accuracy`,
};

// The class a teacher opens from their own results file takes the number no
// dataset assignment uses.
export const YOUR_CLASS = 0;

export const assignmentLabel = (q: number) => (q === YOUR_CLASS ? "Your class" : `Question ${q}`);
