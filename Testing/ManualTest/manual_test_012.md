# Integration Test Report

**Test Case ID:** IT-LOB-001  
**Test Title:** Verify Lobby Player Count Consistency  
**Related Requirement(s):** FR-006, FR-014  
**Tester Name:** Jingwen Huang  
**Date Executed:** 2026-12-06  
**Environment:** Localhost, Windows 11, Node.js, PostgreSQL  
**Branch:** main

## Preconditions

- The backend and database are running.
- At least one public lobby exists.
- All required dependencies are installed.

## Test Steps

| Step | Action | Expected Result | Actual Result | Pass/Fail |
|---|---|---|---|---|
| 1 | Run the Lobby Count Integration Test. | The test connects to the backend API and database. | Connected successfully. | PASS |
| 2 | Compare the lobby player counts from the API and database. | The player counts match. | All three lobby player counts matched. | PASS |
| 3 | Check the player counts displayed by the frontend components. | The displayed counts match the API and database records. | All three lobbies displayed the correct player counts. | PASS |
| 4 | Check the test execution result. | The test finishes without errors and returns exit code 0. | Exit code 0 was returned. | PASS |

## Overall Result

**PASS**

## Evidence & Notes

- **Screenshots/Logs:** [IT-LOB-001.png](./evidence/IT-LOB-001.png)
- **Defects Raised:** None.
- **Additional Notes:** The API, database, and frontend player counts matched for all three public lobbies.