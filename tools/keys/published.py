"""Key pairs that are no secret: the test vectors of RFC 8032, section 7.1.

The receipts of ``data/reference/receipt/vectors.json`` are signed with them. Their public halves
stand in ``test-public-keys.json`` there, so live refuses to start with one.
"""

# The private halves ("SECRET KEY") of TEST 1, TEST 2 and TEST 3, as the RFC prints them.
RFC_8032_SEEDS = (
    "9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60",
    "4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb",
    "c5aa8df43f9f837bedb7442f31dcb7b166d38535076f094b85ce3a2e0b4458f7",
)
