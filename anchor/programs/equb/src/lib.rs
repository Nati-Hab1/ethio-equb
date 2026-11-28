//! # Equb — rotating savings escrow on Solana
//!
//! An Equb is a group of N members who each contribute a fixed amount every
//! round; each round the whole pot goes to one member, in a payout order fixed
//! before the Equb starts. After N rounds every member has been paid once.
//!
//! ## What this program guarantees
//! * Contributions sit in a vault token account whose authority is the Equb PDA.
//!   No keypair (not even the organizer) can move vault funds directly.
//! * The pot can only go to `members[current_round]`, only once every member has
//!   contributed exactly `contribution_amount` of `mint` for that round, and only once.
//! * Rules (amount, mint, member count, payout order, period) are frozen at `start_equb`.
//! * If a round stalls past `round_deadline + grace_seconds`, contributors of that
//!   round can reclaim exactly what they deposited; the Equb is then cancelled.
//!
//! ## What it does NOT guarantee
//! * It cannot force a member who has already been paid to keep contributing in
//!   later rounds. That is a social/credit risk, not a custody risk.
//! * Nothing executes automatically: every state change is a signed transaction.
//!
//! See `anchor/programs/equb/README.md` for the full design and threat model.

use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

declare_id!("FFibFJ1gkF7Zpot6YvBuCYW1UyLXiSeTb3SZHp9s1sxM");

/// Upper bound on members; keeps the account size fixed and the bitmasks in a u32.
pub const MAX_MEMBERS: usize = 20;
pub const EQUB_SEED: &[u8] = b"equb";
pub const VAULT_SEED: &[u8] = b"vault";
/// Minimum round length. Short periods are allowed so devnet demos can show refunds.
pub const MIN_PERIOD_SECONDS: i64 = 60;
pub const MAX_GRACE_SECONDS: i64 = 14 * 86_400;

#[program]
pub mod equb {
    use super::*;

    /// Create the Equb account and its PDA-owned vault. The organizer does NOT
    /// become a member implicitly; the app sends `join_equb` in the same transaction.
    pub fn initialize_equb(
        ctx: Context<InitializeEqub>,
        equb_id: u64,
        contribution_amount: u64,
        max_members: u8,
        period_seconds: i64,
        grace_seconds: i64,
    ) -> Result<()> {
        require!(contribution_amount > 0, EqubError::InvalidAmount);
        require!(
            (2..=MAX_MEMBERS as u8).contains(&max_members),
            EqubError::InvalidMemberCount
        );
        require!(period_seconds >= MIN_PERIOD_SECONDS, EqubError::InvalidPeriod);
        require!(
            (0..=MAX_GRACE_SECONDS).contains(&grace_seconds),
            EqubError::InvalidPeriod
        );
        // The pot must fit in a u64 so payouts can never overflow.
        contribution_amount
            .checked_mul(max_members as u64)
            .ok_or(EqubError::Overflow)?;

        let equb = &mut ctx.accounts.equb;
        equb.organizer = ctx.accounts.organizer.key();
        equb.equb_id = equb_id;
        equb.mint = ctx.accounts.mint.key();
        equb.vault = ctx.accounts.vault.key();
        equb.contribution_amount = contribution_amount;
        equb.period_seconds = period_seconds;
        equb.grace_seconds = grace_seconds;
        equb.max_members = max_members;
        equb.status = EqubStatus::Open;
        equb.current_round = 0;
        equb.round_deadline = 0;
        equb.contributed_mask = 0;
        equb.refunded_mask = 0;
        equb.rounds_paid = 0;
        equb.members = Vec::with_capacity(max_members as usize);
        equb.bump = ctx.bumps.equb;
        equb.vault_bump = ctx.bumps.vault;

        emit!(EqubInitialized {
            equb: equb.key(),
            organizer: equb.organizer,
            mint: equb.mint,
            contribution_amount,
            max_members,
        });
        Ok(())
    }

    /// Register the signer as a member. Join order is the default payout order.
    pub fn join_equb(ctx: Context<JoinEqub>) -> Result<()> {
        let equb = &mut ctx.accounts.equb;
        let member = ctx.accounts.member.key();
        require!(equb.status == EqubStatus::Open, EqubError::NotOpen);
        require!(
            equb.members.len() < equb.max_members as usize,
            EqubError::EqubFull
        );
        // Duplicate-membership prevention: one slot per wallet.
        require!(!equb.members.contains(&member), EqubError::AlreadyMember);
        equb.members.push(member);
        emit!(MemberJoined {
            equb: equb.key(),
            member,
            position: equb.members.len() as u8,
        });
        Ok(())
    }

    /// Organizer may permute the payout order while the Equb is still open.
    /// The new order must contain exactly the current members (no adds/removes).
    pub fn set_payout_order(ctx: Context<OrganizerOnly>, order: Vec<Pubkey>) -> Result<()> {
        let equb = &mut ctx.accounts.equb;
        require!(equb.status == EqubStatus::Open, EqubError::NotOpen);
        require!(order.len() == equb.members.len(), EqubError::InvalidPayoutOrder);
        for (i, key) in order.iter().enumerate() {
            require!(equb.members.contains(key), EqubError::InvalidPayoutOrder);
            // No duplicates inside the new order.
            require!(!order[..i].contains(key), EqubError::InvalidPayoutOrder);
        }
        equb.members = order;
        Ok(())
    }

    /// Freeze the rules and open round 0. Requires a full group.
    pub fn start_equb(ctx: Context<OrganizerOnly>) -> Result<()> {
        let equb = &mut ctx.accounts.equb;
        require!(equb.status == EqubStatus::Open, EqubError::NotOpen);
        require!(
            equb.members.len() == equb.max_members as usize,
            EqubError::NotFull
        );
        let now = Clock::get()?.unix_timestamp;
        equb.status = EqubStatus::Active;
        equb.current_round = 0;
        equb.contributed_mask = 0;
        equb.refunded_mask = 0;
        equb.round_deadline = now.checked_add(equb.period_seconds).ok_or(EqubError::Overflow)?;
        emit!(EqubStarted {
            equb: equb.key(),
            round_deadline: equb.round_deadline,
        });
        Ok(())
    }

    /// Deposit exactly `contribution_amount` of `mint` into the vault for `round`.
    /// `round` must equal `current_round`, which prevents paying into the wrong round.
    pub fn contribute(ctx: Context<Contribute>, round: u8) -> Result<()> {
        let equb = &mut ctx.accounts.equb;
        require!(equb.status == EqubStatus::Active, EqubError::NotActive);
        require!(round == equb.current_round, EqubError::WrongRound);
        let member = ctx.accounts.member.key();
        let index = equb
            .members
            .iter()
            .position(|m| *m == member)
            .ok_or(EqubError::NotMember)?;
        let bit = 1u32 << index;
        // One contribution per member per round.
        require!(equb.contributed_mask & bit == 0, EqubError::AlreadyContributed);

        // The amount is taken from program state, never from the caller.
        token::transfer_checked(
            CpiContext::new(
                ctx.accounts.token_program.key(),
                TransferChecked {
                    from: ctx.accounts.member_token.to_account_info(),
                    mint: ctx.accounts.mint.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                    authority: ctx.accounts.member.to_account_info(),
                },
            ),
            equb.contribution_amount,
            ctx.accounts.mint.decimals,
        )?;

        equb.contributed_mask |= bit;
        emit!(ContributionMade {
            equb: equb.key(),
            member,
            round,
            amount: equb.contribution_amount,
        });
        Ok(())
    }

    /// Pay the full pot to `members[current_round]` and advance (or complete).
    ///
    /// Any member may trigger this: recipient and amount are fixed by program
    /// state, so the organizer cannot block or redirect an eligible payout.
    /// Paying and advancing happen atomically, so a round can never be paid twice
    /// and the Equb can never advance without paying.
    pub fn release_payout(ctx: Context<ReleasePayout>, round: u8) -> Result<()> {
        let equb_key = ctx.accounts.equb.key();
        let equb = &mut ctx.accounts.equb;
        require!(equb.status == EqubStatus::Active, EqubError::NotActive);
        require!(round == equb.current_round, EqubError::WrongRound);
        require!(
            equb.members.contains(&ctx.accounts.caller.key()),
            EqubError::NotMember
        );
        let n = equb.members.len();
        let full_mask: u32 = if n == 32 { u32::MAX } else { (1u32 << n) - 1 };
        require!(
            equb.contributed_mask == full_mask,
            EqubError::RoundIncomplete
        );
        let recipient = equb.members[equb.current_round as usize];
        // Recipient substitution is impossible: the destination must be owned by
        // the scheduled recipient (checked here and in the account constraints).
        require_keys_eq!(
            ctx.accounts.recipient_token.owner,
            recipient,
            EqubError::WrongRecipient
        );
        let pot = equb
            .contribution_amount
            .checked_mul(n as u64)
            .ok_or(EqubError::Overflow)?;

        let organizer = equb.organizer;
        let id_bytes = equb.equb_id.to_le_bytes();
        let signer_seeds: &[&[&[u8]]] = &[&[EQUB_SEED, organizer.as_ref(), &id_bytes, &[equb.bump]]];
        token::transfer_checked(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.key(),
                TransferChecked {
                    from: ctx.accounts.vault.to_account_info(),
                    mint: ctx.accounts.mint.to_account_info(),
                    to: ctx.accounts.recipient_token.to_account_info(),
                    authority: equb.to_account_info(),
                },
                signer_seeds,
            ),
            pot,
            ctx.accounts.mint.decimals,
        )?;

        emit!(PayoutReleased {
            equb: equb_key,
            recipient,
            round,
            amount: pot,
        });

        equb.rounds_paid = equb.rounds_paid.checked_add(1).ok_or(EqubError::Overflow)?;
        equb.contributed_mask = 0;
        if equb.current_round as usize + 1 == n {
            equb.status = EqubStatus::Completed;
            emit!(EqubCompleted { equb: equb_key });
        } else {
            equb.current_round += 1;
            let now = Clock::get()?.unix_timestamp;
            equb.round_deadline = now.checked_add(equb.period_seconds).ok_or(EqubError::Overflow)?;
        }
        Ok(())
    }

    /// Stalled-round safety valve. After `round_deadline + grace_seconds`, if the
    /// round is still incomplete, the Equb is cancelled and each contributor of the
    /// CURRENT round can withdraw exactly their own deposit, once.
    /// Earlier rounds were already paid out, so their funds are not in the vault.
    pub fn claim_refund(ctx: Context<ClaimRefund>, round: u8) -> Result<()> {
        let equb_key = ctx.accounts.equb.key();
        let equb = &mut ctx.accounts.equb;
        require!(
            equb.status == EqubStatus::Active || equb.status == EqubStatus::Cancelled,
            EqubError::NotActive
        );
        require!(round == equb.current_round, EqubError::WrongRound);
        let n = equb.members.len();
        let full_mask: u32 = if n == 32 { u32::MAX } else { (1u32 << n) - 1 };
        if equb.status == EqubStatus::Active {
            let now = Clock::get()?.unix_timestamp;
            let refundable_after = equb
                .round_deadline
                .checked_add(equb.grace_seconds)
                .ok_or(EqubError::Overflow)?;
            require!(now > refundable_after, EqubError::RefundNotAvailable);
            // A fully funded round must be paid out, never refunded.
            require!(equb.contributed_mask != full_mask, EqubError::RoundComplete);
            equb.status = EqubStatus::Cancelled;
            emit!(EqubCancelled { equb: equb_key, round });
        }
        let member = ctx.accounts.member.key();
        let index = equb
            .members
            .iter()
            .position(|m| *m == member)
            .ok_or(EqubError::NotMember)?;
        let bit = 1u32 << index;
        require!(equb.contributed_mask & bit != 0, EqubError::NothingToRefund);
        require!(equb.refunded_mask & bit == 0, EqubError::AlreadyRefunded);
        equb.refunded_mask |= bit;

        let organizer = equb.organizer;
        let id_bytes = equb.equb_id.to_le_bytes();
        let signer_seeds: &[&[&[u8]]] = &[&[EQUB_SEED, organizer.as_ref(), &id_bytes, &[equb.bump]]];
        token::transfer_checked(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.key(),
                TransferChecked {
                    from: ctx.accounts.vault.to_account_info(),
                    mint: ctx.accounts.mint.to_account_info(),
                    to: ctx.accounts.member_token.to_account_info(),
                    authority: equb.to_account_info(),
                },
                signer_seeds,
            ),
            equb.contribution_amount,
            ctx.accounts.mint.decimals,
        )?;
        emit!(RefundClaimed {
            equb: equb_key,
            member,
            round,
            amount: equb.contribution_amount,
        });
        Ok(())
    }
}

// ------------------------------------------------------------------ state

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum EqubStatus {
    Open,
    Active,
    Completed,
    Cancelled,
}

#[account]
#[derive(InitSpace)]
pub struct Equb {
    pub organizer: Pubkey,
    pub equb_id: u64,
    pub mint: Pubkey,
    pub vault: Pubkey,
    pub contribution_amount: u64,
    pub period_seconds: i64,
    pub grace_seconds: i64,
    pub max_members: u8,
    pub status: EqubStatus,
    /// 0-based; `members[current_round]` receives this round's pot.
    pub current_round: u8,
    pub round_deadline: i64,
    /// Bit i set => members[i] contributed in the current round.
    pub contributed_mask: u32,
    /// Bit i set => members[i] reclaimed their deposit after cancellation.
    pub refunded_mask: u32,
    pub rounds_paid: u8,
    /// Payout order. Frozen once status leaves `Open`.
    #[max_len(MAX_MEMBERS)]
    pub members: Vec<Pubkey>,
    pub bump: u8,
    pub vault_bump: u8,
}

// --------------------------------------------------------------- accounts

#[derive(Accounts)]
#[instruction(equb_id: u64)]
pub struct InitializeEqub<'info> {
    #[account(mut)]
    pub organizer: Signer<'info>,
    #[account(
        init,
        payer = organizer,
        space = 8 + Equb::INIT_SPACE,
        seeds = [EQUB_SEED, organizer.key().as_ref(), &equb_id.to_le_bytes()],
        bump
    )]
    pub equb: Account<'info, Equb>,
    pub mint: Account<'info, Mint>,
    /// Vault authority is the Equb PDA itself: only this program can sign for it.
    #[account(
        init,
        payer = organizer,
        seeds = [VAULT_SEED, equb.key().as_ref()],
        bump,
        token::mint = mint,
        token::authority = equb,
    )]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct JoinEqub<'info> {
    pub member: Signer<'info>,
    #[account(
        mut,
        seeds = [EQUB_SEED, equb.organizer.as_ref(), &equb.equb_id.to_le_bytes()],
        bump = equb.bump
    )]
    pub equb: Account<'info, Equb>,
}

#[derive(Accounts)]
pub struct OrganizerOnly<'info> {
    pub organizer: Signer<'info>,
    #[account(
        mut,
        has_one = organizer @ EqubError::Unauthorized,
        seeds = [EQUB_SEED, equb.organizer.as_ref(), &equb.equb_id.to_le_bytes()],
        bump = equb.bump
    )]
    pub equb: Account<'info, Equb>,
}

#[derive(Accounts)]
pub struct Contribute<'info> {
    pub member: Signer<'info>,
    #[account(
        mut,
        seeds = [EQUB_SEED, equb.organizer.as_ref(), &equb.equb_id.to_le_bytes()],
        bump = equb.bump
    )]
    pub equb: Account<'info, Equb>,
    #[account(address = equb.mint @ EqubError::WrongMint)]
    pub mint: Account<'info, Mint>,
    #[account(
        mut,
        token::mint = equb.mint,
        token::authority = member,
    )]
    pub member_token: Account<'info, TokenAccount>,
    /// Must be THE vault recorded at initialization (prevents vault substitution).
    #[account(mut, address = equb.vault @ EqubError::WrongVault)]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct ReleasePayout<'info> {
    pub caller: Signer<'info>,
    #[account(
        mut,
        seeds = [EQUB_SEED, equb.organizer.as_ref(), &equb.equb_id.to_le_bytes()],
        bump = equb.bump
    )]
    pub equb: Account<'info, Equb>,
    #[account(address = equb.mint @ EqubError::WrongMint)]
    pub mint: Account<'info, Mint>,
    #[account(mut, address = equb.vault @ EqubError::WrongVault)]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut, token::mint = equb.mint)]
    pub recipient_token: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct ClaimRefund<'info> {
    pub member: Signer<'info>,
    #[account(
        mut,
        seeds = [EQUB_SEED, equb.organizer.as_ref(), &equb.equb_id.to_le_bytes()],
        bump = equb.bump
    )]
    pub equb: Account<'info, Equb>,
    #[account(address = equb.mint @ EqubError::WrongMint)]
    pub mint: Account<'info, Mint>,
    #[account(mut, address = equb.vault @ EqubError::WrongVault)]
    pub vault: Account<'info, TokenAccount>,
    /// Refunds go only to a token account owned by the original contributor.
    #[account(
        mut,
        token::mint = equb.mint,
        token::authority = member,
    )]
    pub member_token: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

// ----------------------------------------------------------------- events

#[event]
pub struct EqubInitialized {
    pub equb: Pubkey,
    pub organizer: Pubkey,
    pub mint: Pubkey,
    pub contribution_amount: u64,
    pub max_members: u8,
}
#[event]
pub struct MemberJoined {
    pub equb: Pubkey,
    pub member: Pubkey,
    pub position: u8,
}
#[event]
pub struct EqubStarted {
    pub equb: Pubkey,
    pub round_deadline: i64,
}
#[event]
pub struct ContributionMade {
    pub equb: Pubkey,
    pub member: Pubkey,
    pub round: u8,
    pub amount: u64,
}
#[event]
pub struct PayoutReleased {
    pub equb: Pubkey,
    pub recipient: Pubkey,
    pub round: u8,
    pub amount: u64,
}
#[event]
pub struct EqubCompleted {
    pub equb: Pubkey,
}
#[event]
pub struct EqubCancelled {
    pub equb: Pubkey,
    pub round: u8,
}
#[event]
pub struct RefundClaimed {
    pub equb: Pubkey,
    pub member: Pubkey,
    pub round: u8,
    pub amount: u64,
}

// ----------------------------------------------------------------- errors

#[error_code]
pub enum EqubError {
    #[msg("Contribution amount must be greater than zero")]
    InvalidAmount,
    #[msg("Member count must be between 2 and 20")]
    InvalidMemberCount,
    #[msg("Invalid round period or grace period")]
    InvalidPeriod,
    #[msg("Arithmetic overflow")]
    Overflow,
    #[msg("Equb is not open for changes")]
    NotOpen,
    #[msg("Equb is full")]
    EqubFull,
    #[msg("Wallet is already a member")]
    AlreadyMember,
    #[msg("Payout order must be a permutation of the current members")]
    InvalidPayoutOrder,
    #[msg("Equb needs all members before it can start")]
    NotFull,
    #[msg("Equb is not active")]
    NotActive,
    #[msg("Wrong round")]
    WrongRound,
    #[msg("Signer is not a member of this Equb")]
    NotMember,
    #[msg("Member already contributed this round")]
    AlreadyContributed,
    #[msg("Not every member has contributed this round")]
    RoundIncomplete,
    #[msg("Destination is not owned by the scheduled recipient")]
    WrongRecipient,
    #[msg("Token mint does not match this Equb")]
    WrongMint,
    #[msg("Vault account does not match this Equb")]
    WrongVault,
    #[msg("Only the organizer can do this")]
    Unauthorized,
    #[msg("Refunds open only after the round deadline plus grace period")]
    RefundNotAvailable,
    #[msg("Round is fully funded; release the payout instead")]
    RoundComplete,
    #[msg("Nothing to refund for this member")]
    NothingToRefund,
    #[msg("Refund already claimed")]
    AlreadyRefunded,
}
