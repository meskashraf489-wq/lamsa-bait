export class ApiError extends Error {
  code: string;
  status: number;

  constructor(code: string, status = 400) {
    super(code);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}
