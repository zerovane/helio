//! Codex provider 生命周期契约。
//!
//! 回归：`model_providers` 只增不减 —— 每次切换 Profile 都留下一个条目，
//! 实测累积出 `codexzh` / `openai-custom` / `spark`，其中 `spark` 因缺
//! `base_url` 完全不可用。这里证明删除档案时，Helio 自己创建的、且已无人
//! 引用的 provider 会被真正清掉，而用户手写的不受影响。
//!
//! 沿用仓库既有做法（见 `credentials_switch_e2e.rs`）：`#![cfg(unix)]`
//! （`dirs` 在 Windows 不读 `$HOME`），且**整个文件只放一个测试**——
//! `$HOME` 是进程级全局量，多个测试并行会互相覆盖。

#![cfg(unix)]

use anyhow::ensure;
use switch_api::adapters::{codex::CodexAdapter, get_adapter};
use switch_api::db::Database;
use switch_api::models::{ApiProfile, TargetApp};

fn codex_profile(name: &str, provider: &str, url: &str) -> ApiProfile {
    ApiProfile {
        name: name.to_string(),
        provider: provider.to_string(),
        api_url: url.to_string(),
        api_key: "sk-test".to_string(),
        model: Some("test-model".to_string()),
        target_app: Some(TargetApp::Codex),
        ..Default::default()
    }
}

#[test]
fn codex_provider_is_cleaned_up_when_its_last_profile_is_deleted() {
    let home = tempfile::tempdir().expect("create temp home");
    let previous_home = std::env::var("HOME").ok();
    std::env::set_var("HOME", home.path());

    let result = (|| -> anyhow::Result<()> {
        let db = Database::open(home.path().join("helio-e2e.db"))?;
        let adapter = get_adapter(TargetApp::Codex)?;

        // 用户手写的 provider：Helio 从未创建它，任何清理都不得碰。
        let user_provider = "user-handwritten";
        let seeded = serde_json::json!({
            "model_providers": {
                user_provider: {
                    "name": "User",
                    "base_url": "https://user.example/v1",
                    "wire_api": "responses"
                }
            }
        });
        // 场景一：Helio 创建的 provider 在被引用时不被误删。
        // 用 apply_profile_switch 走真实链路，让 ownership 落库。
        let first = db.add_profile(&codex_profile("first", "openai", "https://a.example/v1"))?;
        let mut stored = db.get_profile_by_id(first)?.expect("profile just inserted");
        stored.normalize_keys();
        let shared = switch_api::adapters::resolve_shared_config(
            TargetApp::Codex,
            db.get_shared_config(TargetApp::Codex)?,
        )?;
        switch_api::adapters::apply_profile_switch(&db, TargetApp::Codex, &stored, &shared, false)?;

        // 把用户手写的 provider 混进 live 配置，模拟「用户自己也配过」。
        let mut live = adapter.read_config()?;
        live["model_providers"][user_provider] = seeded["model_providers"][user_provider].clone();
        adapter.write_config(&live)?;

        let after_switch = adapter.read_config()?;
        ensure!(
            CodexAdapter::provider_exists_in_config(&after_switch, "openai"),
            "切换后未写入 Helio 管理的 provider：{after_switch}"
        );
        ensure!(
            CodexAdapter::provider_exists_in_config(&after_switch, user_provider),
            "切换删掉了用户手写的 provider：{after_switch}"
        );

        // 场景二：删除唯一引用它的档案 → provider 被清掉，用户手写的存活。
        let deleted = CodexAdapter::delete_profile_and_cleanup_local(&db, "first")?;
        ensure!(deleted, "档案应已删除");

        let after_delete = adapter.read_config()?;
        ensure!(
            !CodexAdapter::provider_exists_in_config(&after_delete, "openai"),
            "无引用的 Helio provider 未被清理：{after_delete}"
        );
        ensure!(
            CodexAdapter::provider_exists_in_config(&after_delete, user_provider),
            "清理误删了用户手写的 provider：{after_delete}"
        );

        // 场景三：两个档案共用同一 provider 时，删掉其中一个不得清掉 provider。
        let keep = db.add_profile(&codex_profile(
            "keep",
            "shared",
            "https://shared.example/v1",
        ))?;
        let drop = db.add_profile(&codex_profile(
            "drop",
            "shared",
            "https://shared.example/v1",
        ))?;
        for id in [keep, drop] {
            let mut p = db.get_profile_by_id(id)?.expect("profile just inserted");
            p.normalize_keys();
            let shared = switch_api::adapters::resolve_shared_config(
                TargetApp::Codex,
                db.get_shared_config(TargetApp::Codex)?,
            )?;
            switch_api::adapters::apply_profile_switch(&db, TargetApp::Codex, &p, &shared, false)?;
        }
        CodexAdapter::delete_profile_and_cleanup_local(&db, "drop")?;

        let after_partial = adapter.read_config()?;
        ensure!(
            CodexAdapter::provider_exists_in_config(&after_partial, "shared"),
            "仍有档案引用该 provider，却被清理了：{after_partial}"
        );

        // 删掉最后一个引用者 → 这次才允许清理。
        CodexAdapter::delete_profile_and_cleanup_local(&db, "keep")?;
        let after_last = adapter.read_config()?;
        ensure!(
            !CodexAdapter::provider_exists_in_config(&after_last, "shared"),
            "最后一个引用者已删除，provider 仍残留：{after_last}"
        );

        Ok(())
    })();

    match previous_home {
        Some(value) => std::env::set_var("HOME", value),
        None => std::env::remove_var("HOME"),
    }
    result.expect("Codex provider 清理契约失败");
}
