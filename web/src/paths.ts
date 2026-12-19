export const paths = {
  mistakes: (q: number) => `/q/${q}`,
  mistake: (q: number, group: number) => `/q/${q}/mistakes/${group}`,
  flagged: (q: number) => `/q/${q}/flagged`,
  remaining: (q: number) => `/q/${q}/remaining`,
  evidence: (q: number) => `/q/${q}/evidence`,
  test: (q: number, round: number) => `/q/${q}/evidence/tests/${round}`,
  compare: (q: number) => `/q/${q}/evidence/compare`,
  evaluation: (q: number) => `/q/${q}/evidence/evaluation`,
};

// The class a teacher opens from their own results file takes the number no
// dataset assignment uses.
export const YOUR_CLASS = 0;

export const assignmentLabel = (q: number) => (q === YOUR_CLASS ? "Your class" : `Question ${q}`);
