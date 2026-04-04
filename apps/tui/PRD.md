# PRD: CLI Job Scraper Viewer (OpenTUI)

## 1. Product Overview

- **Objective:** To build a keyboard-centric, blazing-fast TUI application for browsing and filtering scraped job postings without relying on a mouse.
- **Target Environment:** Arch Linux + Hyprland, Terminal Emulator (Ghostty).
- **Core Technology:** OpenTUI, Subprocess Control, Markdown parsing.

## 2. UI Layout & Data Structure

- **Dynamic View Structure:**
  - **Default:** A single, full-screen list view for maximum visibility.
  - **Preview Mode:** Dynamically splits the screen (e.g., 60% list / 40% side pane) when triggered.
- **Header Information:**
  - Total Job Count
  - Currently Filtered Job Count
- **List Columns:** Each job entry is formatted cleanly on a single line.
  - `[Platform] | [Company] | [Position] | [City] | [Work Type] | [Work Model] | [Created At]`
- **Data Management:** Scraped JSON payload is loaded into memory and managed as internal state.

## 3. Keybindings & Navigation

Vim-style navigation is fully supported to minimize fatigue and maximize browsing speed.

- **Vertical Movement:**
  - `j` / `k` : Move down / up by one item. _(Note: If the Preview Pane is open, the preview content updates in real-time as the selection changes)._
- **Page Movement:**
  - `Ctrl + d` : Page Down (scroll down half or full screen).
  - `Ctrl + u` : Page Up (scroll up half or full screen).
- **Top/Bottom Jump:**
  - `g` : Jump to the top of the list.
  - `G` : Jump to the bottom of the list.
- **Toggle Preview Pane:**
  - `p` : Toggles the quick preview pane on/off. When active, it displays the following fields for the currently selected job:
    - `Company Summary`
    - `Position Summary`
    - `Requirements`
    - `Tech Stacks`

## 4. Search & Filtering (Smart Query System)

Explicitly triggered Fuzzy Finding combined with a smart prefix system to minimize cognitive load and typing effort.

- **Trigger:** Press `/` to activate the search prompt overlay at the bottom of the screen.
- **Operation Mode:**
  - **Global Fuzzy Match (Default):** Typing a generic keyword (e.g., `devops aws`) performs a fuzzy search across all 6 target fields (`city`, `work_model`, `platform`, `company`, `position`, `work_type`).
  - **Prefix-based Specific Match:** Using short prefixes narrows down the search to specific columns.
    - `c:` for City (e.g., `c:ade` for Adelaide)
    - `m:` for Work Model (e.g., `m:hyb` for Hybrid)
    - `p:` for Position (e.g., `p:plat` for Platform)
    - `cp:` for Company (e.g., `cp:canva` for Canva)
    - `wt:` for Work Type (e.g., `wt:full` for Full-time)
    - `pl:` for Platform (e.g., `pl:seek` for Seek)
  - **Composite Queries:** Users can mix prefixes and global keywords. For example, `c:ade m:hyb aws` filters by Adelaide and Hybrid using the prefixes, then applies global fuzzy matching for 'aws' on the remaining results.
- **State Update:** The list updates in real-time as the user types. Pressing `Enter` or `Esc` closes the prompt and returns focus to the filtered list.

## 5. Actions & External Integrations

The TUI focuses strictly on data exploration and quick skimming. Deep reading and web navigation are delegated to native OS tools.

- **Deep Reading / Detail View (Neovim Handoff)**
  - **Trigger:** `Enter` key.
  - **Process:**
    1. Compile the selected job's full data into a highly readable **Markdown format**.
    2. Save it to a temporary file (e.g., `/tmp/job_detail_<id>.md`).
    3. Suspend the OpenTUI UI rendering and event loop.
    4. Spawn a subprocess `nvim /tmp/job_detail_<id>.md`, handing over the terminal's standard I/O control to Neovim.
    5. Once the user quits Neovim (`:q`), the TUI resumes the process and restores the original list view perfectly.
- **Open URL in Browser**
  - **Trigger:** `o` key.
  - **Process:** Extract the `url` value of the selected job and execute `xdg-open <url>` asynchronously in the background. This ensures the TUI process is not blocked and the UI does not break while the browser opens the job posting.
