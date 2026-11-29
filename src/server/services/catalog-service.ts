import "server-only";
import { groupProgramsByFaculty, type ProgramGroup } from "@/domain/catalog";
import type { CatalogRepository } from "@/server/ports";

export class CatalogService {
  constructor(private readonly catalog: CatalogRepository) {}

  /** Study programs grouped by faculty (FENS first) for registration and profile forms. */
  async listProgramGroups(): Promise<ProgramGroup[]> {
    const [faculties, programs] = await Promise.all([
      this.catalog.listFaculties(),
      this.catalog.listPrograms(),
    ]);
    return groupProgramsByFaculty(faculties, programs);
  }

  async getProgramName(programId: string): Promise<string | null> {
    return (await this.catalog.getProgram(programId))?.name ?? null;
  }
}
