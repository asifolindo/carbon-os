using CarbonOS.Api.Data;
using CarbonOS.Api.Models.Entities;
using CarbonOS.Api.Models.Enums;
using Microsoft.EntityFrameworkCore;

namespace CarbonOS.Api.Services;

/// <summary>
/// Seeds clean, non-demo starter curricula for newly registered users
/// so global users can start with .NET Full-Stack, Frontend React, DSA/CP, or a blank workspace.
/// </summary>
public class TemplateOnboardingService
{
    private readonly CarbonDbContext _db;

    public TemplateOnboardingService(CarbonDbContext db)
    {
        _db = db;
    }

    public async Task SeedTemplateForUserAsync(int userId, string templateKey)
    {
        var key = (templateKey ?? "blank").Trim().ToLowerInvariant();
        if (key == "blank")
        {
            var general = new Sector
            {
                UserId = userId,
                Name = "Core Skills",
                Slug = "core-skills",
                Description = "Your primary learning domain.",
                ColorHex = "#5df0a8",
                IconName = "Layers",
                DisplayOrder = 1
            };
            _db.Sectors.Add(general);
            await _db.SaveChangesAsync();

            var generalTech = new Technology
            {
                UserId = userId,
                SectorId = general.Id,
                Name = "General",
                Slug = "general",
                Category = "Core",
                ColorHex = "#5df0a8",
                DisplayOrder = 1
            };
            _db.Technologies.Add(generalTech);
            await _db.SaveChangesAsync();
            return;
        }

        if (key == "frontend-react")
        {
            await SeedFrontendReactAsync(userId);
            return;
        }

        if (key == "dsa-algorithms")
        {
            await SeedDsaAlgorithmsAsync(userId);
            return;
        }

        // Default rich starter template: .NET Full-Stack Developer (clean, 0 fake activity!)
        await SeedDotNetCleanAsync(userId);
    }

    private async Task SeedFrontendReactAsync(int userId)
    {
        var uiSec = new Sector { UserId = userId, Name = "UI & Styling", Slug = "ui-styling", Description = "Semantic HTML, CSS Grid, Flexbox, and responsive design.", ColorHex = "#38bdf8", IconName = "Layout", DisplayOrder = 1 };
        var jsSec = new Sector { UserId = userId, Name = "JavaScript & TypeScript", Slug = "js-ts", Description = "Closures, async promises, Fetch API, and strict TypeScript.", ColorHex = "#facc15", IconName = "Code2", DisplayOrder = 2 };
        var reactSec = new Sector { UserId = userId, Name = "React Architecture", Slug = "react-arch", Description = "Components, hooks, routing, state, and testing.", ColorHex = "#5df0a8", IconName = "Boxes", DisplayOrder = 3 };
        _db.Sectors.AddRange(uiSec, jsSec, reactSec);
        await _db.SaveChangesAsync();

        var htmlTech = new Technology { UserId = userId, SectorId = uiSec.Id, Name = "HTML & CSS", Slug = "html-css", Category = "Web Core", ColorHex = "#38bdf8", DisplayOrder = 1 };
        var tsTech = new Technology { UserId = userId, SectorId = jsSec.Id, Name = "TypeScript & JS", Slug = "ts-js", Category = "Language", ColorHex = "#facc15", DisplayOrder = 1 };
        var reactTech = new Technology { UserId = userId, SectorId = reactSec.Id, Name = "React", Slug = "react", Category = "Framework", ColorHex = "#5df0a8", DisplayOrder = 1 };
        _db.Technologies.AddRange(htmlTech, tsTech, reactTech);
        await _db.SaveChangesAsync();

        var t1 = new Topic { UserId = userId, SectorId = uiSec.Id, TechnologyId = htmlTech.Id, Name = "Semantic HTML5 & Accessibility", Slug = "semantic-html5", Difficulty = DifficultyLevel.Beginner, Priority = PriorityLevel.High, EstimatedMinutes = 60, Description = "Landmarks, ARIA attributes, and keyboard accessibility." };
        var t2 = new Topic { UserId = userId, SectorId = uiSec.Id, TechnologyId = htmlTech.Id, Name = "CSS Flexbox & Grid", Slug = "css-flexbox-grid", Difficulty = DifficultyLevel.Beginner, Priority = PriorityLevel.High, EstimatedMinutes = 90, Description = "Responsive 1D & 2D layout systems." };
        var t3 = new Topic { UserId = userId, SectorId = jsSec.Id, TechnologyId = tsTech.Id, Name = "Async Promises & Fetch API", Slug = "js-promises-fetch", Difficulty = DifficultyLevel.Intermediate, Priority = PriorityLevel.Critical, EstimatedMinutes = 110, Description = "Event loop, async/await, and REST API fetching." };
        var t4 = new Topic { UserId = userId, SectorId = jsSec.Id, TechnologyId = tsTech.Id, Name = "TypeScript Interfaces & Generics", Slug = "ts-generics", Difficulty = DifficultyLevel.Intermediate, Priority = PriorityLevel.Critical, EstimatedMinutes = 120, Description = "Type-safe component props and generic API clients." };
        var t5 = new Topic { UserId = userId, SectorId = reactSec.Id, TechnologyId = reactTech.Id, Name = "React Components & Hooks", Slug = "react-components-hooks", Difficulty = DifficultyLevel.Intermediate, Priority = PriorityLevel.Critical, EstimatedMinutes = 130, Description = "useState, useEffect, custom hooks, and state lifting." };
        var t6 = new Topic { UserId = userId, SectorId = reactSec.Id, TechnologyId = reactTech.Id, Name = "React Router & SPA Architecture", Slug = "react-router-spa", Difficulty = DifficultyLevel.Intermediate, Priority = PriorityLevel.High, EstimatedMinutes = 90, Description = "Nested routes, URL search state, and code splitting." };
        _db.Topics.AddRange(t1, t2, t3, t4, t5, t6);
        await _db.SaveChangesAsync();

        _db.TopicRelationships.AddRange(
            new TopicRelationship { SourceTopicId = t1.Id, TargetTopicId = t2.Id, RelationshipType = TopicRelationshipType.Prerequisite, Label = "structures", Strength = 4 },
            new TopicRelationship { SourceTopicId = t2.Id, TargetTopicId = t5.Id, RelationshipType = TopicRelationshipType.AppliedIn, Label = "styles UI", Strength = 4 },
            new TopicRelationship { SourceTopicId = t3.Id, TargetTopicId = t4.Id, RelationshipType = TopicRelationshipType.Prerequisite, Label = "typed async", Strength = 5 },
            new TopicRelationship { SourceTopicId = t4.Id, TargetTopicId = t5.Id, RelationshipType = TopicRelationshipType.Prerequisite, Label = "types props", Strength = 5 },
            new TopicRelationship { SourceTopicId = t5.Id, TargetTopicId = t6.Id, RelationshipType = TopicRelationshipType.Prerequisite, Label = "enables SPA", Strength = 5 }
        );

        var path = new LearningPath { UserId = userId, Name = "Modern React & TypeScript Track", Description = "From semantic HTML & CSS Grid to strict TypeScript and production React apps.", TargetRole = "Frontend Engineer", IsPredefined = true, IsActive = true, EstimatedHours = 12 };
        _db.LearningPaths.Add(path);
        await _db.SaveChangesAsync();

        var ordered = new[] { t1, t2, t3, t4, t5, t6 };
        for (var i = 0; i < ordered.Length; i++)
        {
            _db.LearningPathTopics.Add(new LearningPathTopic { LearningPathId = path.Id, TopicId = ordered[i].Id, StageTitle = i < 2 ? "Markup & Layout" : "TypeScript & React", OrderIndex = i + 1, IsRequired = true });
        }
        await _db.SaveChangesAsync();
    }

    private async Task SeedDsaAlgorithmsAsync(int userId)
    {
        var dsSec = new Sector { UserId = userId, Name = "Data Structures", Slug = "data-structures", Description = "Arrays, Hashing, Trees, and Graphs.", ColorHex = "#38bdf8", IconName = "Database", DisplayOrder = 1 };
        var algSec = new Sector { UserId = userId, Name = "Algorithms & Patterns", Slug = "algorithms", Description = "Two Pointers, Binary Search, DP, and Shortest Paths.", ColorHex = "#5df0a8", IconName = "Cpu", DisplayOrder = 2 };
        _db.Sectors.AddRange(dsSec, algSec);
        await _db.SaveChangesAsync();

        var dsTech = new Technology { UserId = userId, SectorId = dsSec.Id, Name = "Core Structures", Slug = "core-structures", Category = "DSA", ColorHex = "#38bdf8", DisplayOrder = 1 };
        var algTech = new Technology { UserId = userId, SectorId = algSec.Id, Name = "Problem Solving", Slug = "problem-solving", Category = "DSA", ColorHex = "#5df0a8", DisplayOrder = 1 };
        _db.Technologies.AddRange(dsTech, algTech);
        await _db.SaveChangesAsync();

        var t1 = new Topic { UserId = userId, SectorId = dsSec.Id, TechnologyId = dsTech.Id, Name = "Arrays, Strings & Hashing", Slug = "arrays-hashing", Difficulty = DifficultyLevel.Beginner, Priority = PriorityLevel.Critical, EstimatedMinutes = 120, Description = "O(1) hash maps, frequency counters, and prefix sums." };
        var t2 = new Topic { UserId = userId, SectorId = algSec.Id, TechnologyId = algTech.Id, Name = "Two Pointers & Sliding Window", Slug = "two-pointers-window", Difficulty = DifficultyLevel.Intermediate, Priority = PriorityLevel.High, EstimatedMinutes = 110, Description = "Subarray optimization and linear-time window scanning." };
        var t3 = new Topic { UserId = userId, SectorId = algSec.Id, TechnologyId = algTech.Id, Name = "Binary Search on Answer", Slug = "binary-search", Difficulty = DifficultyLevel.Intermediate, Priority = PriorityLevel.High, EstimatedMinutes = 100, Description = "Monotonic search spaces and lower/upper bounds." };
        var t4 = new Topic { UserId = userId, SectorId = dsSec.Id, TechnologyId = dsTech.Id, Name = "Trees, Tries & Heaps", Slug = "trees-heaps", Difficulty = DifficultyLevel.Intermediate, Priority = PriorityLevel.High, EstimatedMinutes = 140, Description = "BST invariants, priority queues, and prefix tries." };
        var t5 = new Topic { UserId = userId, SectorId = algSec.Id, TechnologyId = algTech.Id, Name = "Graph Traversal (BFS / DFS)", Slug = "graphs-bfs-dfs", Difficulty = DifficultyLevel.Intermediate, Priority = PriorityLevel.Critical, EstimatedMinutes = 150, Description = "Topological sort, connected components, and shortest paths." };
        var t6 = new Topic { UserId = userId, SectorId = algSec.Id, TechnologyId = algTech.Id, Name = "Dynamic Programming", Slug = "dynamic-programming", Difficulty = DifficultyLevel.Advanced, Priority = PriorityLevel.High, EstimatedMinutes = 180, Description = "State transitions, memoization, and knapsack patterns." };
        _db.Topics.AddRange(t1, t2, t3, t4, t5, t6);
        await _db.SaveChangesAsync();

        _db.TopicRelationships.AddRange(
            new TopicRelationship { SourceTopicId = t1.Id, TargetTopicId = t2.Id, RelationshipType = TopicRelationshipType.Prerequisite, Label = "enables", Strength = 5 },
            new TopicRelationship { SourceTopicId = t1.Id, TargetTopicId = t3.Id, RelationshipType = TopicRelationshipType.Prerequisite, Label = "sorted arrays", Strength = 4 },
            new TopicRelationship { SourceTopicId = t2.Id, TargetTopicId = t4.Id, RelationshipType = TopicRelationshipType.RelatedTo, Label = "recursion", Strength = 3 },
            new TopicRelationship { SourceTopicId = t4.Id, TargetTopicId = t5.Id, RelationshipType = TopicRelationshipType.Prerequisite, Label = "generalizes to", Strength = 5 },
            new TopicRelationship { SourceTopicId = t5.Id, TargetTopicId = t6.Id, RelationshipType = TopicRelationshipType.Prerequisite, Label = "DAG DP", Strength = 5 }
        );

        var path = new LearningPath { UserId = userId, Name = "DSA & Coding Interview Roadmap", Description = "Master core data structures, graph algorithms, and dynamic programming.", TargetRole = "Software Engineer", IsPredefined = true, IsActive = true, EstimatedHours = 20 };
        _db.LearningPaths.Add(path);
        await _db.SaveChangesAsync();

        var ordered = new[] { t1, t2, t3, t4, t5, t6 };
        for (var i = 0; i < ordered.Length; i++)
        {
            _db.LearningPathTopics.Add(new LearningPathTopic { LearningPathId = path.Id, TopicId = ordered[i].Id, StageTitle = i < 3 ? "Linear & Search" : "Trees, Graphs & DP", OrderIndex = i + 1, IsRequired = true });
        }
        await _db.SaveChangesAsync();
    }

    private async Task SeedDotNetCleanAsync(int userId)
    {
        var fundSec = new Sector { UserId = userId, Name = "Programming Fundamentals", Slug = "programming-fundamentals", Description = "Core programming, OOP, and data structures.", ColorHex = "#38bdf8", IconName = "Cpu", DisplayOrder = 1 };
        var backSec = new Sector { UserId = userId, Name = "Backend Development", Slug = "backend-development", Description = "C#, .NET, ASP.NET Core, and REST APIs.", ColorHex = "#5df0a8", IconName = "Server", DisplayOrder = 2 };
        var dbSec = new Sector { UserId = userId, Name = "Database Engineering", Slug = "database-engineering", Description = "SQL, SQL Server, and Entity Framework Core.", ColorHex = "#a78bfa", IconName = "Database", DisplayOrder = 3 };
        var frontSec = new Sector { UserId = userId, Name = "Frontend Development", Slug = "frontend-development", Description = "React, TypeScript, HTML, and CSS.", ColorHex = "#f472b6", IconName = "Layout", DisplayOrder = 4 };
        _db.Sectors.AddRange(fundSec, backSec, dbSec, frontSec);
        await _db.SaveChangesAsync();

        var csharp = new Technology { UserId = userId, SectorId = backSec.Id, Name = "C# & .NET", Slug = "csharp-dotnet", Category = "Backend", ColorHex = "#5df0a8", DisplayOrder = 1 };
        var aspnet = new Technology { UserId = userId, SectorId = backSec.Id, Name = "ASP.NET Core", Slug = "aspnet-core", Category = "Framework", ColorHex = "#10b981", DisplayOrder = 2 };
        var ef = new Technology { UserId = userId, SectorId = dbSec.Id, Name = "SQL & EF Core", Slug = "sql-ef-core", Category = "Database", ColorHex = "#a78bfa", DisplayOrder = 1 };
        var react = new Technology { UserId = userId, SectorId = frontSec.Id, Name = "React & TypeScript", Slug = "react-ts", Category = "Frontend", ColorHex = "#f472b6", DisplayOrder = 1 };
        _db.Technologies.AddRange(csharp, aspnet, ef, react);
        await _db.SaveChangesAsync();

        var t1 = new Topic { UserId = userId, SectorId = fundSec.Id, TechnologyId = csharp.Id, Name = "C# Classes & OOP Pillars", Slug = "csharp-classes-oop", Difficulty = DifficultyLevel.Beginner, Priority = PriorityLevel.Critical, EstimatedMinutes = 120, Description = "Encapsulation, interfaces, composition vs inheritance." };
        var t2 = new Topic { UserId = userId, SectorId = backSec.Id, TechnologyId = csharp.Id, Name = "C# Async/Await & Tasks", Slug = "csharp-async-await", Difficulty = DifficultyLevel.Intermediate, Priority = PriorityLevel.Critical, EstimatedMinutes = 120, Description = "Non-blocking I/O, Task state machines, and CancellationToken." };
        var t3 = new Topic { UserId = userId, SectorId = backSec.Id, TechnologyId = aspnet.Id, Name = "Dependency Injection & Lifetimes", Slug = "dependency-injection", Difficulty = DifficultyLevel.Intermediate, Priority = PriorityLevel.Critical, EstimatedMinutes = 100, Description = "Transient, Scoped, Singleton lifetimes and IoC." };
        var t4 = new Topic { UserId = userId, SectorId = dbSec.Id, TechnologyId = ef.Id, Name = "EF Core DbContext & Migrations", Slug = "ef-core-migrations", Difficulty = DifficultyLevel.Intermediate, Priority = PriorityLevel.Critical, EstimatedMinutes = 120, Description = "Relational schema modeling, Fluent API, and migrations." };
        var t5 = new Topic { UserId = userId, SectorId = backSec.Id, TechnologyId = aspnet.Id, Name = "ASP.NET Core Middleware & REST", Slug = "aspnet-core-middleware", Difficulty = DifficultyLevel.Intermediate, Priority = PriorityLevel.Critical, EstimatedMinutes = 110, Description = "HTTP request pipeline, DTO validation, and error handling." };
        var t6 = new Topic { UserId = userId, SectorId = frontSec.Id, TechnologyId = react.Id, Name = "React Components & Hooks", Slug = "react-hooks-state", Difficulty = DifficultyLevel.Intermediate, Priority = PriorityLevel.High, EstimatedMinutes = 120, Description = "Type-safe UI components consuming REST APIs." };
        _db.Topics.AddRange(t1, t2, t3, t4, t5, t6);
        await _db.SaveChangesAsync();

        _db.TopicRelationships.AddRange(
            new TopicRelationship { SourceTopicId = t1.Id, TargetTopicId = t2.Id, RelationshipType = TopicRelationshipType.Prerequisite, Label = "enables", Strength = 4 },
            new TopicRelationship { SourceTopicId = t1.Id, TargetTopicId = t3.Id, RelationshipType = TopicRelationshipType.Prerequisite, Label = "interfaces for DI", Strength = 5 },
            new TopicRelationship { SourceTopicId = t3.Id, TargetTopicId = t4.Id, RelationshipType = TopicRelationshipType.Uses, Label = "scoped DbContext", Strength = 4 },
            new TopicRelationship { SourceTopicId = t3.Id, TargetTopicId = t5.Id, RelationshipType = TopicRelationshipType.Prerequisite, Label = "wires pipeline", Strength = 5 },
            new TopicRelationship { SourceTopicId = t5.Id, TargetTopicId = t6.Id, RelationshipType = TopicRelationshipType.AppliedIn, Label = "consumed by UI", Strength = 5 }
        );

        var path = new LearningPath { UserId = userId, Name = ".NET Full-Stack Developer Roadmap", Description = "Core C#, ASP.NET Core, EF Core, SQL Server, and React + TypeScript.", TargetRole = ".NET Full-Stack Developer", IsPredefined = true, IsActive = true, EstimatedHours = 24 };
        _db.LearningPaths.Add(path);
        await _db.SaveChangesAsync();

        var ordered = new[] { t1, t2, t3, t4, t5, t6 };
        for (var i = 0; i < ordered.Length; i++)
        {
            _db.LearningPathTopics.Add(new LearningPathTopic { LearningPathId = path.Id, TopicId = ordered[i].Id, StageTitle = i < 3 ? "C# & .NET Core" : "Persistence, APIs & React", OrderIndex = i + 1, IsRequired = true });
        }
        await _db.SaveChangesAsync();
    }
}
