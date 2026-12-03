import { createProject, getProjects } from "./project-service";

export async function testDatabase() {
  await createProject({
    name: "MotionFlow Test Project",
    description: "Testing local database",
    videoRatio: "16:9",
  });

  const projects = await getProjects();

  console.log("Database berhasil:", projects);

  return projects;
}
