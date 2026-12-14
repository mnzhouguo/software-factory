CREATE DATABASE IF NOT EXISTS oh_factory
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_unicode_ci;

USE oh_factory;

CREATE TABLE IF NOT EXISTS workspaces (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(64) NOT NULL,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_workspaces_slug (slug)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS requirement_modules (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  workspace_id BIGINT UNSIGNED NOT NULL,
  `key` VARCHAR(64) NOT NULL,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(500) NULL,
  domain VARCHAR(120) NOT NULL,
  domain_key VARCHAR(64) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_requirement_modules_workspace_key (workspace_id, `key`),
  KEY idx_requirement_modules_workspace (workspace_id),
  CONSTRAINT fk_requirement_modules_workspace
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS requirement_sources (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  workspace_id BIGINT UNSIGNED NOT NULL,
  type ENUM('wechat_chat', 'meeting_transcript', 'manual') NOT NULL,
  title VARCHAR(255) NOT NULL,
  raw_content MEDIUMTEXT NOT NULL,
  meta_json JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_requirement_sources_workspace (workspace_id),
  CONSTRAINT fk_requirement_sources_workspace
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id)
    ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS requirements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  workspace_id BIGINT UNSIGNED NOT NULL,
  source_id BIGINT UNSIGNED NULL,
  title VARCHAR(255) NOT NULL,
  module_key VARCHAR(64) NOT NULL DEFAULT 'uncategorized',
  status ENUM('draft', 'clarifying', 'ready', 'archived') NOT NULL DEFAULT 'draft',
  markdown_content MEDIUMTEXT NOT NULL,
  clarification_json JSON NULL,
  latest_run_id BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_requirements_workspace (workspace_id),
  KEY idx_requirements_status (status),
  KEY idx_requirements_module (module_key),
  KEY idx_requirements_updated (updated_at),
  CONSTRAINT fk_requirements_workspace
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_requirements_source
    FOREIGN KEY (source_id) REFERENCES requirement_sources(id)
    ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS agent_runs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  workspace_id BIGINT UNSIGNED NOT NULL,
  requirement_id BIGINT UNSIGNED NULL,
  agent_type VARCHAR(64) NOT NULL,
  status ENUM('queued', 'running', 'succeeded', 'failed') NOT NULL DEFAULT 'queued',
  prompt_text MEDIUMTEXT NULL,
  output_text MEDIUMTEXT NULL,
  error_text TEXT NULL,
  started_at DATETIME NULL,
  finished_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_agent_runs_workspace (workspace_id),
  KEY idx_agent_runs_requirement (requirement_id),
  CONSTRAINT fk_agent_runs_workspace
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_agent_runs_requirement
    FOREIGN KEY (requirement_id) REFERENCES requirements(id)
    ON DELETE SET NULL
) ENGINE=InnoDB;
