# Defect Report

**Defect ID:** DEF-004  
**Title:** Search Bars Become Too Narrow on Mobile Screens  
**Severity:** Low  
**Related Requirement:** FR-009  
**Related Test Case:** MOB-001  
**Environment:** Localhost, Windows 11, Google Chrome DevTools  
**Status:** Open

## Description

The search bars on the Lobby Feed and Forum pages become too narrow on mobile screens. The limited space makes searching difficult.

## Steps to Reproduce

1. Open CampusGG in Chrome.
2. Enable mobile device mode in Chrome DevTools.
3. Open the Lobby Feed and check the search bar.
4. Open the Forum and check the search bar.
5. Adjust the screen width and observe the layout.

## Results

- **Expected Result:** Search bars and buttons remain readable and usable at different screen sizes.
- **Actual Result:** The search bars become too narrow when placed between the filter and creation buttons.

## Evidence

- [Lobby Feed Screenshot](../ManualTest/evidence/MOB-001-1-lobby.png)
- [Forum Layout Screenshot](../ManualTest/evidence/MOB-001-2-forum.png)
- [GitHub Issue #169](https://github.com/MAGG4444/CampusGG/issues/169)

## Resolution

- **Suspected Cause:** The search bar and buttons share limited horizontal space on smaller screens.
- **Fix:** Pending. Adjust the layout for different screen sizes.
- **Verification After Fix:** Retest MOB-001 after the layout is updated.