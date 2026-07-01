import type { KnowledgeRootStatusChecker } from "@/src/domain/ports";
import { checkKnowledgeRootStatus, resolveDefaultKnowledgeRoot } from "./knowledge-root-adapter";

export function createDefaultKnowledgeRootStatusChecker(): KnowledgeRootStatusChecker {
  return {
    check: checkKnowledgeRootStatus
  };
}

export { resolveDefaultKnowledgeRoot };
