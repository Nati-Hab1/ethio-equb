/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/equb.json`.
 */
export type Equb = {
  "address": "FFibFJ1gkF7Zpot6YvBuCYW1UyLXiSeTb3SZHp9s1sxM",
  "metadata": {
    "name": "equb",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Equb rotating savings escrow on Solana"
  },
  "instructions": [
    {
      "name": "claimRefund",
      "docs": [
        "Stalled-round safety valve. After `round_deadline + grace_seconds`, if the",
        "round is still incomplete, the Equb is cancelled and each contributor of the",
        "CURRENT round can withdraw exactly their own deposit, once.",
        "Earlier rounds were already paid out, so their funds are not in the vault."
      ],
      "discriminator": [
        15,
        16,
        30,
        161,
        255,
        228,
        97,
        60
      ],
      "accounts": [
        {
          "name": "member",
          "signer": true
        },
        {
          "name": "equb",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  101,
                  113,
                  117,
                  98
                ]
              },
              {
                "kind": "account",
                "path": "equb.organizer",
                "account": "equb"
              },
              {
                "kind": "account",
                "path": "equb.equbId",
                "account": "equb"
              }
            ]
          }
        },
        {
          "name": "mint"
        },
        {
          "name": "vault",
          "writable": true
        },
        {
          "name": "memberToken",
          "docs": [
            "Refunds go only to a token account owned by the original contributor."
          ],
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "round",
          "type": "u8"
        }
      ]
    },
    {
      "name": "contribute",
      "docs": [
        "Deposit exactly `contribution_amount` of `mint` into the vault for `round`.",
        "`round` must equal `current_round`, which prevents paying into the wrong round."
      ],
      "discriminator": [
        82,
        33,
        68,
        131,
        32,
        0,
        205,
        95
      ],
      "accounts": [
        {
          "name": "member",
          "signer": true
        },
        {
          "name": "equb",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  101,
                  113,
                  117,
                  98
                ]
              },
              {
                "kind": "account",
                "path": "equb.organizer",
                "account": "equb"
              },
              {
                "kind": "account",
                "path": "equb.equbId",
                "account": "equb"
              }
            ]
          }
        },
        {
          "name": "mint"
        },
        {
          "name": "memberToken",
          "writable": true
        },
        {
          "name": "vault",
          "docs": [
            "Must be THE vault recorded at initialization (prevents vault substitution)."
          ],
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "round",
          "type": "u8"
        }
      ]
    },
    {
      "name": "initializeEqub",
      "docs": [
        "Create the Equb account and its PDA-owned vault. The organizer does NOT",
        "become a member implicitly; the app sends `join_equb` in the same transaction."
      ],
      "discriminator": [
        99,
        224,
        30,
        145,
        64,
        159,
        110,
        230
      ],
      "accounts": [
        {
          "name": "organizer",
          "writable": true,
          "signer": true
        },
        {
          "name": "equb",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  101,
                  113,
                  117,
                  98
                ]
              },
              {
                "kind": "account",
                "path": "organizer"
              },
              {
                "kind": "arg",
                "path": "equbId"
              }
            ]
          }
        },
        {
          "name": "mint"
        },
        {
          "name": "vault",
          "docs": [
            "Vault authority is the Equb PDA itself: only this program can sign for it."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "equb"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "equbId",
          "type": "u64"
        },
        {
          "name": "contributionAmount",
          "type": "u64"
        },
        {
          "name": "maxMembers",
          "type": "u8"
        },
        {
          "name": "periodSeconds",
          "type": "i64"
        },
        {
          "name": "graceSeconds",
          "type": "i64"
        }
      ]
    },
    {
      "name": "joinEqub",
      "docs": [
        "Register the signer as a member. Join order is the default payout order."
      ],
      "discriminator": [
        86,
        167,
        29,
        9,
        240,
        23,
        218,
        221
      ],
      "accounts": [
        {
          "name": "member",
          "signer": true
        },
        {
          "name": "equb",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  101,
                  113,
                  117,
                  98
                ]
              },
              {
                "kind": "account",
                "path": "equb.organizer",
                "account": "equb"
              },
              {
                "kind": "account",
                "path": "equb.equbId",
                "account": "equb"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "releasePayout",
      "docs": [
        "Pay the full pot to `members[current_round]` and advance (or complete).",
        "",
        "Any member may trigger this: recipient and amount are fixed by program",
        "state, so the organizer cannot block or redirect an eligible payout.",
        "Paying and advancing happen atomically, so a round can never be paid twice",
        "and the Equb can never advance without paying."
      ],
      "discriminator": [
        181,
        87,
        198,
        92,
        64,
        3,
        24,
        155
      ],
      "accounts": [
        {
          "name": "caller",
          "signer": true
        },
        {
          "name": "equb",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  101,
                  113,
                  117,
                  98
                ]
              },
              {
                "kind": "account",
                "path": "equb.organizer",
                "account": "equb"
              },
              {
                "kind": "account",
                "path": "equb.equbId",
                "account": "equb"
              }
            ]
          }
        },
        {
          "name": "mint"
        },
        {
          "name": "vault",
          "writable": true
        },
        {
          "name": "recipientToken",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "round",
          "type": "u8"
        }
      ]
    },
    {
      "name": "setPayoutOrder",
      "docs": [
        "Organizer may permute the payout order while the Equb is still open.",
        "The new order must contain exactly the current members (no adds/removes)."
      ],
      "discriminator": [
        58,
        68,
        21,
        175,
        173,
        109,
        120,
        65
      ],
      "accounts": [
        {
          "name": "organizer",
          "signer": true,
          "relations": [
            "equb"
          ]
        },
        {
          "name": "equb",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  101,
                  113,
                  117,
                  98
                ]
              },
              {
                "kind": "account",
                "path": "equb.organizer",
                "account": "equb"
              },
              {
                "kind": "account",
                "path": "equb.equbId",
                "account": "equb"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "order",
          "type": {
            "vec": "pubkey"
          }
        }
      ]
    },
    {
      "name": "startEqub",
      "docs": [
        "Freeze the rules and open round 0. Requires a full group."
      ],
      "discriminator": [
        2,
        197,
        45,
        35,
        170,
        175,
        178,
        114
      ],
      "accounts": [
        {
          "name": "organizer",
          "signer": true,
          "relations": [
            "equb"
          ]
        },
        {
          "name": "equb",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  101,
                  113,
                  117,
                  98
                ]
              },
              {
                "kind": "account",
                "path": "equb.organizer",
                "account": "equb"
              },
              {
                "kind": "account",
                "path": "equb.equbId",
                "account": "equb"
              }
            ]
          }
        }
      ],
      "args": []
    }
  ],
  "accounts": [
    {
      "name": "equb",
      "discriminator": [
        216,
        246,
        151,
        46,
        61,
        244,
        140,
        98
      ]
    }
  ],
  "events": [
    {
      "name": "contributionMade",
      "discriminator": [
        81,
        218,
        72,
        109,
        93,
        96,
        131,
        199
      ]
    },
    {
      "name": "equbCancelled",
      "discriminator": [
        94,
        3,
        89,
        253,
        187,
        112,
        239,
        200
      ]
    },
    {
      "name": "equbCompleted",
      "discriminator": [
        180,
        23,
        254,
        131,
        224,
        66,
        70,
        136
      ]
    },
    {
      "name": "equbInitialized",
      "discriminator": [
        236,
        83,
        84,
        35,
        72,
        58,
        158,
        207
      ]
    },
    {
      "name": "equbStarted",
      "discriminator": [
        74,
        6,
        215,
        243,
        190,
        136,
        129,
        75
      ]
    },
    {
      "name": "memberJoined",
      "discriminator": [
        156,
        199,
        149,
        88,
        193,
        203,
        191,
        210
      ]
    },
    {
      "name": "payoutReleased",
      "discriminator": [
        245,
        195,
        37,
        2,
        200,
        70,
        126,
        210
      ]
    },
    {
      "name": "refundClaimed",
      "discriminator": [
        136,
        64,
        242,
        99,
        4,
        244,
        208,
        130
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "invalidAmount",
      "msg": "Contribution amount must be greater than zero"
    },
    {
      "code": 6001,
      "name": "invalidMemberCount",
      "msg": "Member count must be between 2 and 20"
    },
    {
      "code": 6002,
      "name": "invalidPeriod",
      "msg": "Invalid round period or grace period"
    },
    {
      "code": 6003,
      "name": "overflow",
      "msg": "Arithmetic overflow"
    },
    {
      "code": 6004,
      "name": "notOpen",
      "msg": "Equb is not open for changes"
    },
    {
      "code": 6005,
      "name": "equbFull",
      "msg": "Equb is full"
    },
    {
      "code": 6006,
      "name": "alreadyMember",
      "msg": "Wallet is already a member"
    },
    {
      "code": 6007,
      "name": "invalidPayoutOrder",
      "msg": "Payout order must be a permutation of the current members"
    },
    {
      "code": 6008,
      "name": "notFull",
      "msg": "Equb needs all members before it can start"
    },
    {
      "code": 6009,
      "name": "notActive",
      "msg": "Equb is not active"
    },
    {
      "code": 6010,
      "name": "wrongRound",
      "msg": "Wrong round"
    },
    {
      "code": 6011,
      "name": "notMember",
      "msg": "Signer is not a member of this Equb"
    },
    {
      "code": 6012,
      "name": "alreadyContributed",
      "msg": "Member already contributed this round"
    },
    {
      "code": 6013,
      "name": "roundIncomplete",
      "msg": "Not every member has contributed this round"
    },
    {
      "code": 6014,
      "name": "wrongRecipient",
      "msg": "Destination is not owned by the scheduled recipient"
    },
    {
      "code": 6015,
      "name": "wrongMint",
      "msg": "Token mint does not match this Equb"
    },
    {
      "code": 6016,
      "name": "wrongVault",
      "msg": "Vault account does not match this Equb"
    },
    {
      "code": 6017,
      "name": "unauthorized",
      "msg": "Only the organizer can do this"
    },
    {
      "code": 6018,
      "name": "refundNotAvailable",
      "msg": "Refunds open only after the round deadline plus grace period"
    },
    {
      "code": 6019,
      "name": "roundComplete",
      "msg": "Round is fully funded; release the payout instead"
    },
    {
      "code": 6020,
      "name": "nothingToRefund",
      "msg": "Nothing to refund for this member"
    },
    {
      "code": 6021,
      "name": "alreadyRefunded",
      "msg": "Refund already claimed"
    }
  ],
  "types": [
    {
      "name": "contributionMade",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "equb",
            "type": "pubkey"
          },
          {
            "name": "member",
            "type": "pubkey"
          },
          {
            "name": "round",
            "type": "u8"
          },
          {
            "name": "amount",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "equb",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "organizer",
            "type": "pubkey"
          },
          {
            "name": "equbId",
            "type": "u64"
          },
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "vault",
            "type": "pubkey"
          },
          {
            "name": "contributionAmount",
            "type": "u64"
          },
          {
            "name": "periodSeconds",
            "type": "i64"
          },
          {
            "name": "graceSeconds",
            "type": "i64"
          },
          {
            "name": "maxMembers",
            "type": "u8"
          },
          {
            "name": "status",
            "type": {
              "defined": {
                "name": "equbStatus"
              }
            }
          },
          {
            "name": "currentRound",
            "docs": [
              "0-based; `members[current_round]` receives this round's pot."
            ],
            "type": "u8"
          },
          {
            "name": "roundDeadline",
            "type": "i64"
          },
          {
            "name": "contributedMask",
            "docs": [
              "Bit i set => members[i] contributed in the current round."
            ],
            "type": "u32"
          },
          {
            "name": "refundedMask",
            "docs": [
              "Bit i set => members[i] reclaimed their deposit after cancellation."
            ],
            "type": "u32"
          },
          {
            "name": "roundsPaid",
            "type": "u8"
          },
          {
            "name": "members",
            "docs": [
              "Payout order. Frozen once status leaves `Open`."
            ],
            "type": {
              "vec": "pubkey"
            }
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "vaultBump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "equbCancelled",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "equb",
            "type": "pubkey"
          },
          {
            "name": "round",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "equbCompleted",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "equb",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "equbInitialized",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "equb",
            "type": "pubkey"
          },
          {
            "name": "organizer",
            "type": "pubkey"
          },
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "contributionAmount",
            "type": "u64"
          },
          {
            "name": "maxMembers",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "equbStarted",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "equb",
            "type": "pubkey"
          },
          {
            "name": "roundDeadline",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "equbStatus",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "open"
          },
          {
            "name": "active"
          },
          {
            "name": "completed"
          },
          {
            "name": "cancelled"
          }
        ]
      }
    },
    {
      "name": "memberJoined",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "equb",
            "type": "pubkey"
          },
          {
            "name": "member",
            "type": "pubkey"
          },
          {
            "name": "position",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "payoutReleased",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "equb",
            "type": "pubkey"
          },
          {
            "name": "recipient",
            "type": "pubkey"
          },
          {
            "name": "round",
            "type": "u8"
          },
          {
            "name": "amount",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "refundClaimed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "equb",
            "type": "pubkey"
          },
          {
            "name": "member",
            "type": "pubkey"
          },
          {
            "name": "round",
            "type": "u8"
          },
          {
            "name": "amount",
            "type": "u64"
          }
        ]
      }
    }
  ]
};
