# Repository Instructions

## Mandatory Test-First & Verification Workflow

- Every **new feature or bug fix** must add or update its corresponding test case (`TC-XX`) in both `TEST_CASES.md` and `tests/test_e2e.py` **before** implementing the change.
- After **every code change**, run the complete automated E2E suite before committing/pushing:
  ```bash
  python3 tests/test_e2e.py
  ```
- Do not push unless all test cases report `PASS`.
