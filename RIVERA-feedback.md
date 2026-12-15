This is using the ezfinance manager sample business.
- (experimental )Low priority: When you have the last release of the ez finance manager .exe,
  it boots the shortcut to the old program and does not run a setup to update.
  I had to manually delete the program folder and re run the setup to update.

- (experimental)Low priority:  Installation is still the same thing, no option of directory
  installation, It automatically installs the program in local/program folder.

- (done) High priority: reload in the very top tabs or pressing ctrl + r set you back
  in the very start of the program, perhaps this is leftover from debugging?

- (n/a) Low priority: Undo and redo tabs does not do anything in the edit button tab
  on the very top for now (built-in for electron and it only works for inputs)

- (done) Medium priority: In "add line +" feature in the "add entry +" function in the
  journal entry tab, once you add a new line, you cannot undo it, so you have
  to scratch the entry and start again to redo it if you made an error.

- (done) Medium Priority: I think it's better in the add entry function, in the add
  journal entries tab, to rename "reference no" to "journal entry number" so
  you will not be confused with the ref no in the charts of accounts.

- (intentional) Medium Priority: When you made an added entry using add entry in the journal
  tab, then void the entry, you enter a new entry, the previous voided entry
  still takes the ref number. Essentially, if you made an entry using ref no 2.
  then you voided that entry, you can no longer use ref no 2 and you will skip
  to ref no. 3 in add entry. 

- (done) Low priority: In add journal entry, what does
  "created by" in the app? Kindly add a small tiny text on what it does. 

- (done) High Priority: Voided accounts stay in the journal entries with no way to hide it.
  There's also no option to just remove or edit the entry when you made an
  accounting error. This app is no dark souls difficulty fam. 😭✌

- (done) Medium Priority: Entering a negative number in the journal entry shows an
  entry map error, perhaps you mean to give a warning that negative numbers are
  not accepted?

- (done) High Priority: Really need that t account view option for easy reading in the
  ledger tab. It's ok in the excel, but The description format is really bad to
  read, especially the debit credit balance.

- (done) Low priority: When you do a print UJBT and choose print out pdf file, the
  text cannot be selected as it's like baked into an image itself rather than a
  standard text print. Perhaps an option to print it in csv form like the one
  in ledger tab is a good point of innovation as well. 

- (clarify) Low priority: exporting the ledger tab and openning the csv file in ms excel, 
  the owner's capital account title has corrupted text. -AJE to Worksheet tabs 
  are still WIP, no probs about that.

In a seperate business I just called Bruh
- (done) High priority: Entering Journal entry does not enter or update the ledger
  entry until reloaded in the view option tab on very top. This also happens in
  the sample business as well.

- (fixed?) Medium priority: When I add ref no. in add entry function in journal entry
  tab, it keeps saying that 2 and 3 are already taken. In order to input the
  2nd entry, I have to put ref no. 4. Then in putting the 3rd journal entry, i
  need to put ref no 5 in order to add the entry.

These are my previous input comments for stuff to work on. I removed the ones
that are duplicated.

- (electron built-in)Low prioirity: No option for installer setup.  By default and no option, it
  install it in my appdata\local\programs. There should be a choice of either
  an automatic and manual install in the setup.

- (done) Very low prioirity: Chart of accounts is perfect! Couldn't ask for more.
  Maybe an indicator of contra asset like it was shown in unadjusted trial
  balance?

- (later) Medium Priority: Don't forget the currency denomination at the first debit
  account and credit account. Think about that later on in the end after
  getting the whole program to work

- (clarify) Low priority: There should be a another button tab to switch a one period
  month to another (i.e going from jan 1 to jan 31 to Feb 1 to Feb 28),
  otherwise, It's near perfect.

- (done) High priority: For ledger tab, Have an option view for T accounts like I had
  indicated in the outline. That's because in both practicing and calculating
  ledger balances, it's much more faster to see it in T account form than just
  the given ledger form from our lessons. Otherwise, all other functions like
  the assets sub tab, search function, and export is damn beautiful to see.

- (done) Medium priority: In Adjusted Trial Balance tab, it needs to have an option to
  view which one is adjusting entries for easy viewing. Also, AJE numbering can
  help if there's no ref. Balance sheet tab, closing entries, and post closing
  trial balance is to be discussed in the future after core functionalities are
  done. I know what to do and what goes on in a balance sheet but that will be
  on hold for now till we get the core functions.

- (figma please) Low priority: For the worksheet tab, As of now, it's very painful to look at
  and is the saddest part of the program as of now.  please follow my outline
  in regards to worksheet tab form. It's based on the real columnar worksheet
  that actual accountants use and been thought in accounting school. I have
  many full worksheet example that starts from unadjusted trial balance to post
  closing trial balance. Complete with all the step by step processes if you
  need to have more clarification as well. 

- (on the next build) Very low priority: Currency denominations are needed in the first debit and
  credit account in a tab.


Cycle 2:
- (partial)AJE, balance sheet, closing entries, pcbt, and worksheet is wip

- (done)Income statement is still in wip. Remeber to switch revenue to income

- (done)In worksheet, remember to follow the format of a complete worksheet. I can
  provide it again when we get to that point.

- (done)In journal entries, can we just also have a delete entry feature? [low
  priority]

- (done)In general  ledger t account view,  switch the credit and date/description
  placement. Put a line under it so its more consistent and easier to read.
  Refer to the given pictures I have on how t account balances work. [Medium
  priority]

- (done) qol feature: when you export pdf, file explorer should open where it was
  saved or mention ----where it is saved in the file explorer. By default, it
  goes to downloads. [very low priority]

Cycle 3:
- (done) The ability to print general journal.

- (done) Having reference number in the general ledger (put it in the side of the
  date, see if that looks ok).

- (done) We need checks for auto validation. A simple check if accounts are balanced
  or not. In the computation, you should be able to see if it goes to the
  negative or in  the red as a sign of imbalance. This is what I talked about
  earlier on my annecdote testing.

- The adjusting entries, adjusted trial balance, income statement, and worksheet are wip, so I cant comment nor doccument it.
