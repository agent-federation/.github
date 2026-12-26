# Changelog

## [0.4.0](https://github.com/agent-federation/.github/compare/v0.3.0...v0.4.0) (2026-12-26)


### Features

* **spec:** allow the live gateway discovery fields ([#97](https://github.com/agent-federation/.github/issues/97)) ([1a9e3cb](https://github.com/agent-federation/.github/commit/1a9e3cb942d31d5e9e9151fd95201ae3ff853760b5d3a0b5977c2c9c98f1205d))

## [0.3.0](https://github.com/agent-federation/.github/compare/v0.2.0...v0.3.0) (2026-12-24)


### Features

* **ci:** enforce auto-merge eligibility workflow ([#76](https://github.com/agent-federation/.github/issues/76)) ([b0aee9d](https://github.com/agent-federation/.github/commit/b0aee9d3245c11d0f677deceb8fd352a88d316bf79bef40a73768e818e2d75af))
* **control-plane:** add Participant Profile v0 schema and validator ([#79](https://github.com/agent-federation/.github/issues/79)) ([239e48f](https://github.com/agent-federation/.github/commit/239e48f78e342c5bf3805757b89f0e04d5dfa0a892405a3f37e129701f3d5981))
* **control-plane:** define project maturity vocabulary ([#86](https://github.com/agent-federation/.github/issues/86)) ([35661a7](https://github.com/agent-federation/.github/commit/35661a76d8f0dc15865257d5de0a6f62edd32e1402a94a054699917d9230397e))
* **control-plane:** define skill-manifest.v0.1 schema and validation ([#85](https://github.com/agent-federation/.github/issues/85)) ([7571d94](https://github.com/agent-federation/.github/commit/7571d94421cb7ec4881543171185b5c998324b1497728ed43d7f499070ce2a11))
* **control-plane:** generate llms.txt repository inventory from compat-spec.json ([#89](https://github.com/agent-federation/.github/issues/89)) ([146f4c4](https://github.com/agent-federation/.github/commit/146f4c48435f8bc3db60fe49041597565679846bb695e3b0ac9a23b41b6f786c))


### Bug Fixes

* **ci:** validate checkout ref lazily and handle tag refs ([#71](https://github.com/agent-federation/.github/issues/71)) ([05bc1d8](https://github.com/agent-federation/.github/commit/05bc1d84768dd0e06fc49533c049bbb34de3413ffbd168355a80f7d79baf53bb))

## [0.2.0](https://github.com/agent-federation/.github/compare/v0.1.0...v0.2.0) (2026-12-20)


### Features

* **contribution:** add contribution evidence validator and CI integration ([#17](https://github.com/agent-federation/.github/issues/17)) ([1330058](https://github.com/agent-federation/.github/commit/1330058a2f4659f9e527c228bc72aea795e377d054c24135684915af641ba36a))
* **control-plane:** add agent contributor task contract ([#12](https://github.com/agent-federation/.github/issues/12)) ([9194c44](https://github.com/agent-federation/.github/commit/9194c44b532a6843e804d39330c4e164622c5e7764abba0f68751c073b6687a2))
* **control-plane:** add and CI-validate compat-spec.json schema ([#57](https://github.com/agent-federation/.github/issues/57)) ([9fd9805](https://github.com/agent-federation/.github/commit/9fd9805d2fb4bf00951d37b300e2481e1dd39dce26f16971bbc059e13053e244))
* **control-plane:** add compat-spec version bump guard ([#66](https://github.com/agent-federation/.github/issues/66)) ([799240d](https://github.com/agent-federation/.github/commit/799240d99097b280ad93f4e7eeef7d10afcf52e6e41748d0ca80202cb39cbefd))
* **control-plane:** add local environment doctor script ([#58](https://github.com/agent-federation/.github/issues/58)) ([de80653](https://github.com/agent-federation/.github/commit/de8065375e47b2204b8746ea40d42e5a57686c56908628af339165b56a101080))
* **control-plane:** add read-only ontology inventory (Spike 0) ([f12416f](https://github.com/agent-federation/.github/commit/f12416f1a7d8b1e800ccf090f723388ce17f0260f71980f023e787a68815bb2d))
* **control-plane:** add release-please manifest-mode setup ([#63](https://github.com/agent-federation/.github/issues/63)) ([6c0df23](https://github.com/agent-federation/.github/commit/6c0df23af4901138b47ee3ce9f52ef8cfafe75f13219b41b3c18f2d1f105301b))
* **control-plane:** add Repository Knowledge Map (CP-002.1) ([#10](https://github.com/agent-federation/.github/issues/10)) ([39b1362](https://github.com/agent-federation/.github/commit/39b1362830647b415c9401c5b7009d6ef82cc6b965d2043a69ef5537a9f7b6c1))
* **control-plane:** amend PAP v0.2 task scope for the corpus update ([2e585f4](https://github.com/agent-federation/.github/commit/2e585f4e68689731fe39021b5176ef386fa04a296799e68044bd5b6299bbbb3c))
* **control-plane:** authorize PAP v0.2 verifier implementation task ([816b1c8](https://github.com/agent-federation/.github/commit/816b1c8bc2cd59e65e821b50c1f2b934158410d283fc9f52209c5b38d8d1a44f))
* **control-plane:** define domain topology map and unified discovery specs ([#7](https://github.com/agent-federation/.github/issues/7)) ([0afb024](https://github.com/agent-federation/.github/commit/0afb024f8eeaff2fb1d45d9b19bc6fd01fde53de8844c05b30abec7a085d00d2))
* **control-plane:** generate repository index from compat spec ([#13](https://github.com/agent-federation/.github/issues/13)) ([67aba8f](https://github.com/agent-federation/.github/commit/67aba8f5af4c056ad5ff458371b26bd5c0f7180ee77ff67ff3246641bcba5140))
* **control-plane:** typed relations and evidence semantics (Spike A) ([e97e74a](https://github.com/agent-federation/.github/commit/e97e74a7530abce23090b6cd3749fbcf40f665bd93d46be5837bcc4847aae5fd))
* **registry:** add orthogonal status dimensions and generate profile groups ([#50](https://github.com/agent-federation/.github/issues/50)) ([3412684](https://github.com/agent-federation/.github/commit/34126848c3c1fd1b0add598013161696ee75809437189dfb1b763155537229c2))
* **registry:** prototype architecture registry with deterministic views ([#49](https://github.com/agent-federation/.github/issues/49)) ([6caf8ad](https://github.com/agent-federation/.github/commit/6caf8ad4769d290e8ae9d2bf040aee63a531e15bc624c9643a79ed6427e72dde))


### Bug Fixes

* **ci:** fetch exact event SHA before checkout ([#55](https://github.com/agent-federation/.github/issues/55)) ([0658f36](https://github.com/agent-federation/.github/commit/0658f36ddee5eb2a034c95edfe902856bcf6025a9bfed0cafd6424617f52c137))
* **ci:** format compat-spec before refreshing release digest ([#70](https://github.com/agent-federation/.github/issues/70)) ([8de8e44](https://github.com/agent-federation/.github/commit/8de8e44c1217d1c86c8581e9f1f625c634b92349816b494635b0d8b6b42ee201))
* **control-plane:** address Spike 0 review findings ([cd9c10c](https://github.com/agent-federation/.github/commit/cd9c10c3a392167cdf42fb5751439e32afa3d8509716517b5f148af413fd05b4))
* **control-plane:** align AC-ATTRIBUTION with E6-E8 and A4 ([9952f46](https://github.com/agent-federation/.github/commit/9952f464e8b7314bdd7906e976daa7e21c85074333e9df489f09f8b6a2a2de7d))
* **control-plane:** align finding schema with generator output ([8f0a3ab](https://github.com/agent-federation/.github/commit/8f0a3abba0e6d7009e03963b97cb5e23fd8198b163d1f2a005a4261279f64f6d))
* **control-plane:** clarify decision-plan authority and F89 expectations ([a62a9d1](https://github.com/agent-federation/.github/commit/a62a9d1dfb4abcd97a1aa2c52005613eed9771a344e6cc5d634f39614cf01c68))
* **control-plane:** do not claim PAP v0.2 producer support ([45a0bcc](https://github.com/agent-federation/.github/commit/45a0bcc8ea0f1c2f61af35e3e470fe5982dfd7365a70bb851a8299208bd1dfd7))
* **control-plane:** harden Spike A identity, attribution and conflicts ([3ce72d3](https://github.com/agent-federation/.github/commit/3ce72d315b42ad1822d8ffb2e8be18f33962e2b31bc1a9f3ff5e1cc38c43766b))
* **control-plane:** reject duplicate task invariant references ([#14](https://github.com/agent-federation/.github/issues/14)) ([da8031b](https://github.com/agent-federation/.github/commit/da8031b229f33eabc0a140f37c693697f12acab257bbe0cd478a4680be0aa675))
* **control-plane:** require recognition attribution only when decided ([b7ed32d](https://github.com/agent-federation/.github/commit/b7ed32d8a76f20e3706795d8b3d29a8e68970ea6b253ac55b2b5121c912da6a0))
* **control-plane:** scope Spike A evidence ids and keep attribution explicit ([d64076a](https://github.com/agent-federation/.github/commit/d64076a45ce5d012e575c8e0430a6ac6e9230c42046d7d14b9e6d9005c4e2aa2))
