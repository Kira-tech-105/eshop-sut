---
name: domain-bva-test-designer
description: Design comprehensive software test suites using Equivalence Partitioning (Domain Testing) and Boundary Value Analysis (BVA) through a disciplined, step-by-step workflow. Use when the user asks to perform domain testing, boundary value analysis, generate test cases for a feature specification, or produce test design reports and AI audit logs.
---
# Domain and BVA Test Designer

Apply Equivalence Partitioning (Domain Testing) and Boundary Value Analysis (BVA) to software requirements using an interactive, step-by-step engineering workflow rather than one-shot generation. This skill enforces human-in-the-loop review at each stage, guides source code verification on the System Under Test (SUT), produces structured Markdown test documentation, and automatically generates AI Audit Report entries and Git commit checkpoints.

## When to Use

  * The user asks to apply Domain Testing, Equivalence Partitioning (EP), or Boundary Value Analysis (BVA) to a feature or functional requirement (FR).
  * The user wants to design structured test cases from a System Requirements Specification (SRS) or feature description (such as EShop features FR-01 through FR-24).
  * The user needs step-by-step test design documentation, AI gap analysis prompts, or an AI Audit Report log.

## Steps

### Step 1: Identify Variables, Constraints, and Code Verification Points

Analyze the provided requirement specification (along with cross-cutting GUI, security, or state constraints) and extract all testable dimensions:

1.  **Input variables**: Form fields, API payload parameters, query parameters, URL path variables, headers (such as JWT tokens or roles).
2.  **State variables**: System states, database counts, order status lifecycle, or shopping cart states.
3.  **Output and GUI constraints**: Calculated fields, exact labels, formatting rules (currency symbols, thousand separators), confirmation dialogs, and error placement.
4.  **Implicit or unstated constraints**: Place any undocumented limits (such as database column max length or stock limits) inside parentheses `(Proposed: ...)` so the tester can verify them against the source code or SUT.

Present these variables in a structured summary table. Ask the user to review and confirm the variables before proceeding to Step 2. Remind the user to run a Git commit (`git commit -m "test(<FR>): step 1 - identify domain variables and constraints"`) after confirming this step.

### Step 2: Equivalence Partitioning (Domain Testing)

Once the variables are confirmed, partition the domain of each variable into mutually exclusive sub-domains:

1.  **Valid Partitions (EP-Valid)**: Values that the specification states must be accepted or processed normally.
2.  **Invalid Partitions (EP-Invalid)**: Values that violate format, range, type, state transition, or authorization rules.
3.  **Security and Cross-Cutting Partitions**: XSS payloads, SQL injection strings, IDOR (mismatched resource ownership), or privilege escalation payloads (such as injecting `role` attributes).

Format the output as an Equivalence Partitioning table with columns:

  * `Partition ID` (e.g., `EP-FR04-01`)
  * `Variable / Dimension`
  * `Partition Type` (`Valid` / `Invalid` / `Security`)
  * `Condition / Sub-domain Description`
  * `Representative Sample Value`
  * `Expected System Behavior`

Include a clear explanation of the partitioning logic for each variable. Pause and ask the user to review and approve the partitions before moving to Step 3. Remind the user to create a Git commit (`git commit -m "test(<FR>): step 2 - equivalence partitioning"`).

### Step 3: Boundary Value Analysis (BVA)

Identify the exact boundaries between partitions (both numerical/length ranges and discrete state/authorization boundaries):

1.  **2-Value or 3-Value BVA for continuous, numerical, or length ranges**:
      * Below minimum (`min - 1`)
      * At minimum (`min`)
      * Just above minimum (`min + 1`)
      * Just below maximum (`max - 1`)
      * At maximum (`max`)
      * Above maximum (`max + 1`)
2.  **Discrete and Lifecycle Boundaries**:
      * State transitions (e.g., immediately before a final state such as `shipping` vs. at the target state `delivered` vs. `canceled`).
      * Authorization boundaries (e.g., `GET` public endpoint vs. `POST/PUT/DELETE` protected endpoint; `role = 'user'` vs. `role = 'admin'`).
      * Empty vs. non-empty collection boundaries (`0` items vs. `1` item vs. `2` items).

Output a Boundary Value Analysis table with columns:

  * `BVA ID` (e.g., `BVA-FR04-01`)
  * `Target Boundary`
  * `Boundary Point Type` (`min - 1`, `min`, `min + 1`, `max - 1`, `max`, `max + 1`, or `State/Auth Edge`)
  * `Test Value / Action`
  * `Expected Result`

Pause for human review before generating the final test suite, and remind the user to create a Git commit (`git commit -m "test(<FR>): step 3 - boundary value analysis"`).

### Step 4: Test Case Specification

Combine the approved Equivalence Partitions and Boundary Values into an executable Test Case Specification table:

  * Use Weak Normal / Strong Robust coverage for critical multi-variable interactions (such as Token State x Role x HTTP Method) while avoiding combinatorial explosion on simple independent form fields.
  * Include columns:
      * `TC ID` (e.g., `TC-FR04-001`)
      * `Title / Objective`
      * `Technique` (`EP`, `BVA`, or `EP + BVA`)
      * `Traceability` (Partition/Boundary IDs covered, e.g., `EP-FR04-01, BVA-FR04-02`)
      * `Preconditions`
      * `Test Steps & Input Data`
      * `Expected Result`
      * `Actual Result` (Leave as `[Pending Execution]`)
      * `Status` (`[Pending]`)

Remind the user to commit the generated test suite (`git commit -m "test(<FR>): step 4 - test case specification"`).

### Step 5: Automated Test Execution Script & Reporting Engine

Generate an executable automated test script to execute the designed test cases programmatically against the SUT (choose Node.js/Axios or Python/Requests for API test cases; Playwright/Puppeteer for frontend GUI flows):

1.  **Script Architecture & Configuration**:
      * Read target URLs and credentials from configuration (e.g., `http://localhost:3000` for Backend API, `admin@eshop.com` / `Admin123!`, `test@eshop.com` / `Test1234!`).
      * Implement individual test functions or test suites mapped 1:1 with the `TC ID`s defined in Step 4.
      * Capture execution status (`Passed`, `Failed`, `Error`), response status code, response time, and mismatch details (expected vs. actual).
2.  **Report & Result Exporters**:
      * Export a structured machine-readable result file: `results_<FR_ID>.json` (containing per-case execution results, pass/fail booleans, assertion error logs).
      * Export a clean Markdown Test Report: `REPORT_<FR_ID>.md` containing:
          * Test Suite Summary: Total cases, Passed, Failed, Pass Rate (%).
          * Detailed Execution Table: `TC ID`, `Objective`, `Status` (PASS/FAIL), `HTTP Status / UI State`, `Failure Reason`.
          * List of suspected bugs with reproduction payloads to feed into Step 6 and GitHub Issues.
3.  Provide the exact shell command to run the script (e.g., `node test_fr04.js` or `pytest test_fr04.py`).
4.  Remind the user to commit the test script and execution artifacts (`git commit -m "test(<FR>): step 5 - automated test script and report generation"`).

### Step 6: AI Gap Analysis & Audit Log Generation

After generating the test cases, provide two mandatory closing sections to support human review and reporting:

1.  **AI Gap Analysis Checklist**: Highlight specific areas where AI test design cannot see the ground truth without runtime or source code inspection (e.g., actual SQLite schema limits, hidden frontend-only validation vs. backend API validation, race conditions, or undocumented business logic) and instruct the user on what to check manually on the SUT.
2.  **AI Audit Report Entry**: Output a ready-to-copy Markdown block containing:
      * **AI Tool Name**: Model and IDE used (e.g., Claude Opus / Antigravity or Gemini)
      * **Date and Time**: Current timestamp
      * **Prompt Used**: Summary or exact prompt of the current step
      * **AI Output Summary**: Summary of artifacts produced
      * **Human Review & Refinements**: Placeholders for the student to document what they corrected or added after inspecting the SUT.

Remind the user to commit the final report and audit log (`git commit -m "docs(<FR>): step 5 - gap analysis and AI audit log"`).

## Gotchas

  * Never dump all 5 steps in a single response unless the user explicitly asks for a batch export. The core principle of AI-First disciplined testing is guiding the process step-by-step with human review between stages.
  * Do not invent rigid business rules as facts. Always wrap unstated boundaries in `(Proposed: ...)` so the tester knows to verify them against the SUT.
  * Ensure all generated documentation uses clean Markdown tables without em-dashes so it can be directly exported to PDF or committed to Git.