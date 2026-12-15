export function redirectTarget(input: string): string;

declare const redirectWorker: {
  fetch(request: Request): Response | Promise<Response>;
};

export default redirectWorker;
