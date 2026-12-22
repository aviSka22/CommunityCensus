# How the technical team reaches the systems

For gate G1 (FV-S03-03): each line is ticked by a person, with a name and a date, for the test and the live environment. The names stand in the owner's own list until D6 is answered; here are roles. Source: master plan Parts 9 and 15. S46 adds which command each role may run.

**Accounts**

- [ ] Every person has a personal account at each provider. No sign-in is shared, written down or passed on.
- [ ] Two-step sign-in is on for every one of them: hosting, both storage accounts, the domain, the SMS providers, the build service, and the two app stores.
- [ ] Each account has a second person who can recover it (`secrets-inventory.md` says who).
- [ ] Someone who leaves loses every account the same day, and each secret they held is changed.

**The server**

- [ ] It is reached by a personal key, never with a password, and work is done through `sudo`, so that each act carries a name.
- [ ] Only ports 80 and 443 are open to everyone. The port for administration is open to named addresses or a private connection only.
- [ ] Ubuntu's own security updates are switched on (`provision` installs them).

**The database**

- [ ] It has no public address.
- [ ] A person reaches it only through the server or a private connection, under a personal login, with the provider's access log switched on.
- [ ] Nobody uses `census_app` or `census_release` by hand. The admin account is used for the preparation step and then put away.
- [ ] No row of a family is copied out, shown on a shared screen or sent to anyone. Named data leaves only by the two-person request route.

**The commands**

- [ ] Each use of an `ops` command is an entry in the audit trail with the actor type `technical` and the person's own account name (`OPERATOR_ID`).
- [ ] Two people know the way to stop the server and to call the provider.

**The data**

- [ ] Real family data is on live only. A live copy is never restored to test; the restore command refuses it.
- [ ] The private half of the backup key and the spare TLS key are with the two key holders, offline, and never on a server beyond the one run that needs them.
