using System.Text.Json;
using CarbonOS.Api.Models.Entities;
using CarbonOS.Api.Models.Enums;
using CarbonOS.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace CarbonOS.Api.Data;

public static class DatabaseSeeder
{
    public static async Task SeedAsync(CarbonDbContext db)
    {
        if (!await db.Users.AnyAsync())
        {
            db.Users.Add(new AppUser
            {
                Email = "local@carbon.os",
                DisplayName = "Local Developer (Demo)",
                PasswordHash = PasswordHasherUtil.HashPassword("carbon-demo-local"),
                ActiveTemplate = "dotnet-fullstack",
                CreatedAtUtc = DateTime.UtcNow
            });
            await db.SaveChangesAsync();
        }

        if (!await db.UserSettings.IgnoreQueryFilters().AnyAsync())
        {
            db.UserSettings.Add(new UserSettings
            {
                ThemeMode = "light",
                AccentColor = "#5df0a8",
                DailyStudyTargetMinutes = 120,
                WeeklyStudyTargetMinutes = 720,
                DefaultCountdownMinutes = 45,
                PomodoroWorkMinutes = 25,
                ShortBreakMinutes = 5,
                LongBreakMinutes = 15,
                PomodoroCyclesBeforeLongBreak = 4,
                RevisionIntervalsCsv = "1,3,7,14,30",
                WeekStartDay = "Monday",
                DateTimeFormat = "24h",
                EnableReminders = true,
                EnableAutosave = true
            });
            await db.SaveChangesAsync();
        }

        if (!await db.ActiveTimerStates.IgnoreQueryFilters().AnyAsync())
        {
            db.ActiveTimerStates.Add(new ActiveTimerState
            {
                Mode = TimerMode.Pomodoro,
                Status = TimerRunStatus.Idle,
                TargetDurationSeconds = 25 * 60,
                PomodoroWorkMinutes = 25,
                ShortBreakMinutes = 5,
                LongBreakMinutes = 15,
                CyclesBeforeLongBreak = 4,
                CurrentCycle = 1
            });
            await db.SaveChangesAsync();
        }

        if (await db.Sectors.IgnoreQueryFilters().AnyAsync())
        {
            return;
        }

        var now = DateTime.UtcNow;

        // 1. SECTORS (8 initial sectors)
        var sectors = new List<Sector>
        {
            new() { Name = "Programming Fundamentals", Slug = "programming-fundamentals", Description = "Core computational thinking, syntax, OOP, data structures, and algorithms.", ColorHex = "#f59e0b", IconName = "Cpu", DisplayOrder = 1 },
            new() { Name = "Frontend Development", Slug = "frontend-development", Description = "Web document structure, modern responsive layouts, JavaScript runtime, and TypeScript.", ColorHex = "#38bdf8", IconName = "Layout", DisplayOrder = 2 },
            new() { Name = "Backend Development", Slug = "backend-development", Description = "C#, .NET runtime, ASP.NET Core architecture, RESTful Web APIs, and server engineering.", ColorHex = "#5df0a8", IconName = "Server", DisplayOrder = 3 },
            new() { Name = "Database Engineering", Slug = "database-engineering", Description = "Relational schema design, T-SQL, SQL Server internals, indexing, and Entity Framework Core.", ColorHex = "#a78bfa", IconName = "Database", DisplayOrder = 4 },
            new() { Name = "Frameworks & Libraries", Slug = "frameworks-libraries", Description = "React component architecture, client routing, state management, and auth ecosystems.", ColorHex = "#ec4899", IconName = "Boxes", DisplayOrder = 5 },
            new() { Name = "Software Engineering Fundamentals", Slug = "software-engineering", Description = "Clean architecture, SOLID design principles, automated testing, and systematic debugging.", ColorHex = "#2dd4bf", IconName = "ShieldCheck", DisplayOrder = 6 },
            new() { Name = "DevOps & Deployment", Slug = "devops-deployment", Description = "Containerization with Docker, CI/CD automation pipelines, cloud hosting, and observability.", ColorHex = "#fb7185", IconName = "Cloud", DisplayOrder = 7 },
            new() { Name = "Tools & Ecosystem", Slug = "tools-ecosystem", Description = "Git version control workflows, CLI productivity, package managers, and developer tooling.", ColorHex = "#94a3b8", IconName = "Wrench", DisplayOrder = 8 }
        };
        db.Sectors.AddRange(sectors);
        await db.SaveChangesAsync();

        Sector S(string slug) => sectors.First(s => s.Slug == slug);

        // 2. TECHNOLOGIES
        var techs = new List<Technology>
        {
            new() { SectorId = S("programming-fundamentals").Id, Name = "Core Programming", Slug = "core-programming", Description = "Variables, types, branching, loops, and functions.", Category = "Foundations", ColorHex = "#fbbf24", DisplayOrder = 1 },
            new() { SectorId = S("programming-fundamentals").Id, Name = "Object-Oriented Programming", Slug = "oop", Description = "Encapsulation, abstraction, inheritance, and polymorphism.", Category = "Paradigms", ColorHex = "#f59e0b", DisplayOrder = 2 },
            new() { SectorId = S("programming-fundamentals").Id, Name = "Data Structures & Algorithms", Slug = "dsa", Description = "Collections, hashing, trees, graphs, and Big-O complexity.", Category = "Computer Science", ColorHex = "#d97706", DisplayOrder = 3 },

            new() { SectorId = S("frontend-development").Id, Name = "HTML", Slug = "html", Description = "Semantic markup, accessibility landmarks, and forms.", Category = "Web Core", ColorHex = "#fb923c", DisplayOrder = 1 },
            new() { SectorId = S("frontend-development").Id, Name = "CSS", Slug = "css", Description = "Flexbox, Grid, custom properties, glassmorphism, and responsive design.", Category = "Web Core", ColorHex = "#38bdf8", DisplayOrder = 2 },
            new() { SectorId = S("frontend-development").Id, Name = "JavaScript", Slug = "javascript", Description = "Closures, event loop, async promises, DOM, and Fetch API.", Category = "Language", ColorHex = "#facc15", DisplayOrder = 3 },
            new() { SectorId = S("frontend-development").Id, Name = "TypeScript", Slug = "typescript", Description = "Static typing, interfaces, union types, and generics for scalable UI code.", Category = "Language", ColorHex = "#60a5fa", DisplayOrder = 4 },

            new() { SectorId = S("backend-development").Id, Name = "C#", Slug = "csharp", Description = "Modern C# language features, records, generics, LINQ, and async/await.", Category = "Language", ColorHex = "#5df0a8", DisplayOrder = 1 },
            new() { SectorId = S("backend-development").Id, Name = ".NET", Slug = "dotnet", Description = "CLR execution model, dependency injection container, configuration, and logging.", Category = "Runtime", ColorHex = "#34d399", DisplayOrder = 2 },
            new() { SectorId = S("backend-development").Id, Name = "ASP.NET Core", Slug = "aspnet-core", Description = "HTTP request pipeline, middleware, routing, filters, and hosting.", Category = "Framework", ColorHex = "#10b981", DisplayOrder = 3 },
            new() { SectorId = S("backend-development").Id, Name = "Web API & REST", Slug = "web-api", Description = "HTTP semantics, RESTful endpoints, DTOs, validation, and status codes.", Category = "API Design", ColorHex = "#2dd4bf", DisplayOrder = 4 },

            new() { SectorId = S("database-engineering").Id, Name = "SQL", Slug = "sql", Description = "Relational querying, joins, aggregations, subqueries, and set operations.", Category = "Query Language", ColorHex = "#c084fc", DisplayOrder = 1 },
            new() { SectorId = S("database-engineering").Id, Name = "SQL Server", Slug = "sql-server", Description = "Views, stored procedures, triggers, indexes, constraints, and execution plans.", Category = "RDBMS", ColorHex = "#a78bfa", DisplayOrder = 2 },
            new() { SectorId = S("database-engineering").Id, Name = "Entity Framework Core", Slug = "ef-core", Description = "ORM mapping, migrations, navigation properties, LINQ translation, and tracking.", Category = "ORM", ColorHex = "#8b5cf6", DisplayOrder = 3 },

            new() { SectorId = S("frameworks-libraries").Id, Name = "React", Slug = "react", Description = "Declarative components, hooks, state lifecycle, and composition patterns.", Category = "UI Library", ColorHex = "#f472b6", DisplayOrder = 1 },
            new() { SectorId = S("frameworks-libraries").Id, Name = "Authentication & Security", Slug = "auth-security", Description = "JWT tokens, cookie/session security, RBAC claims, and OWASP protections.", Category = "Security", ColorHex = "#ec4899", DisplayOrder = 2 },

            new() { SectorId = S("software-engineering").Id, Name = "Architecture & Principles", Slug = "architecture-principles", Description = "SOLID principles, Clean Architecture, separation of concerns, and modular boundaries.", Category = "Architecture", ColorHex = "#2dd4bf", DisplayOrder = 1 },
            new() { SectorId = S("software-engineering").Id, Name = "Testing & Debugging", Slug = "testing-debugging", Description = "xUnit automated testing, integration tests, mocking, and root-cause debugging.", Category = "Quality", ColorHex = "#14b8a6", DisplayOrder = 2 },

            new() { SectorId = S("devops-deployment").Id, Name = "Docker", Slug = "docker", Description = "Container images, multi-stage Dockerfiles, volumes, and Docker Compose.", Category = "Containers", ColorHex = "#fb7185", DisplayOrder = 1 },
            new() { SectorId = S("devops-deployment").Id, Name = "CI/CD & Deployment", Slug = "cicd-deployment", Description = "Automated build/test pipelines, environment secrets, and production hosting.", Category = "Delivery", ColorHex = "#f43f5e", DisplayOrder = 2 },

            new() { SectorId = S("tools-ecosystem").Id, Name = "Git", Slug = "git", Description = "Branching strategies, interactive rebasing, merge conflict resolution, and history.", Category = "Version Control", ColorHex = "#94a3b8", DisplayOrder = 1 }
        };
        db.Technologies.AddRange(techs);
        await db.SaveChangesAsync();

        Technology T(string slug) => techs.First(t => t.Slug == slug);

        // 3. SUBJECT MODULES
        var modules = new List<SubjectModule>
        {
            new() { TechnologyId = T("core-programming").Id, Name = "Syntax & Control Flow", Description = "Primitive data types, expressions, conditionals, and iteration.", DisplayOrder = 1 },
            new() { TechnologyId = T("oop").Id, Name = "Class Design & Contracts", Description = "Object state, behavior, inheritance, and interface contracts.", DisplayOrder = 1 },
            new() { TechnologyId = T("csharp").Id, Name = "Modern C# & Async Programming", Description = "Generics, LINQ expressions, Task-based asynchronous programming.", DisplayOrder = 1 },
            new() { TechnologyId = T("dotnet").Id, Name = "Inversion of Control & Hosting", Description = "Service lifetimes, DI registration, options pattern.", DisplayOrder = 1 },
            new() { TechnologyId = T("aspnet-core").Id, Name = "HTTP Pipeline & Middleware", Description = "Request/response delegation, exception handling, CORS.", DisplayOrder = 1 },
            new() { TechnologyId = T("web-api").Id, Name = "REST Contracts & Validation", Description = "HTTP verbs, status codes, DTO boundaries, validation.", DisplayOrder = 1 },
            new() { TechnologyId = T("sql").Id, Name = "Relational Querying", Description = "Joins, grouping, window functions, and relational algebra.", DisplayOrder = 1 },
            new() { TechnologyId = T("sql-server").Id, Name = "Programmability & Performance", Description = "Views, stored procedures, triggers, and B-tree indexes.", DisplayOrder = 1 },
            new() { TechnologyId = T("ef-core").Id, Name = "Modeling & Query Translation", Description = "Fluent API, migrations, navigation properties, and change tracking.", DisplayOrder = 1 },
            new() { TechnologyId = T("react").Id, Name = "Component & Hook Architecture", Description = "Props, state, effects, custom hooks, and SPA routing.", DisplayOrder = 1 }
        };
        db.SubjectModules.AddRange(modules);
        await db.SaveChangesAsync();

        int? Mod(string techSlug) => modules.FirstOrDefault(m => m.TechnologyId == T(techSlug).Id)?.Id;

        // 4. CENTRAL TOPICS (40 realistic .NET Full-Stack topics)
        Topic CreateTopic(
            string name, string slug, string techSlug, DifficultyLevel diff, PriorityLevel prio,
            TopicStatus status, int estMins, string desc, DateTime? started = null, DateTime? completed = null)
        {
            var tech = T(techSlug);
            return new Topic
            {
                Name = name,
                Slug = slug,
                SectorId = tech.SectorId,
                TechnologyId = tech.Id,
                SubjectModuleId = Mod(techSlug),
                Difficulty = diff,
                Priority = prio,
                Status = status,
                EstimatedMinutes = estMins,
                ActualStudyMinutes = 0,
                Description = desc,
                CreatedAtUtc = now.AddDays(-25),
                StartedAtUtc = started,
                CompletedAtUtc = completed,
                UpdatedAtUtc = now
            };
        }

        var topics = new List<Topic>
        {
            // Programming Fundamentals
            CreateTopic("Variables & Data Types", "variables-data-types", "core-programming", DifficultyLevel.Beginner, PriorityLevel.High, TopicStatus.Mastered, 60, "Value vs reference types, memory allocation basics, immutability, and type safety.", now.AddDays(-24), now.AddDays(-22)),
            CreateTopic("Control Flow & Loops", "control-flow-loops", "core-programming", DifficultyLevel.Beginner, PriorityLevel.High, TopicStatus.Mastered, 60, "Branching expressions, pattern matching switch expressions, and iteration constructs.", now.AddDays(-23), now.AddDays(-21)),
            CreateTopic("Functions & Pure Logic", "functions-pure-logic", "core-programming", DifficultyLevel.Beginner, PriorityLevel.High, TopicStatus.Mastered, 75, "Parameters, return contracts, scope, closures, and minimizing side effects.", now.AddDays(-21), now.AddDays(-19)),
            CreateTopic("C# Classes & OOP Pillars", "csharp-classes-oop", "oop", DifficultyLevel.Beginner, PriorityLevel.Critical, TopicStatus.Mastered, 120, "Encapsulation, constructors, properties, composition vs inheritance, and polymorphism.", now.AddDays(-19), now.AddDays(-16)),
            CreateTopic("Data Structures & Hashing", "data-structures-hashing", "dsa", DifficultyLevel.Intermediate, PriorityLevel.High, TopicStatus.Learning, 150, "Arrays, lists, dictionaries/hash maps, sets, queues, stacks, and lookup trade-offs.", now.AddDays(-8)),
            CreateTopic("Algorithmic Complexity (Big-O)", "algorithmic-complexity", "dsa", DifficultyLevel.Intermediate, PriorityLevel.Medium, TopicStatus.NotStarted, 120, "Analyzing time and space growth rates across nested loops, sorting, and indexed lookups."),

            // Frontend Development
            CreateTopic("Semantic HTML5 & Accessibility", "semantic-html5", "html", DifficultyLevel.Beginner, PriorityLevel.High, TopicStatus.Mastered, 75, "Document landmarks, accessible forms, ARIA roles, keyboard focus order, and SEO semantics.", now.AddDays(-20), now.AddDays(-18)),
            CreateTopic("CSS Flexbox & Grid", "css-flexbox-grid", "css", DifficultyLevel.Beginner, PriorityLevel.High, TopicStatus.Mastered, 110, "One-dimensional and two-dimensional layout engines, alignment, and gap distribution.", now.AddDays(-18), now.AddDays(-15)),
            CreateTopic("Responsive Design Systems", "responsive-design", "css", DifficultyLevel.Intermediate, PriorityLevel.High, TopicStatus.RevisionDue, 90, "Fluid typography, media/container queries, design tokens, and adaptive breakpoints.", now.AddDays(-15)),
            CreateTopic("JavaScript Promises & Event Loop", "javascript-promises", "javascript", DifficultyLevel.Intermediate, PriorityLevel.Critical, TopicStatus.Learning, 120, "Call stack, microtask queue, Promise chaining, async/await error propagation.", now.AddDays(-10)),
            CreateTopic("JavaScript Fetch API", "javascript-fetch-api", "javascript", DifficultyLevel.Intermediate, PriorityLevel.High, TopicStatus.Learning, 90, "HTTP requests from the browser, headers, JSON serialization, AbortController, and CORS.", now.AddDays(-7)),
            CreateTopic("TypeScript Interfaces & Generics", "typescript-interfaces-generics", "typescript", DifficultyLevel.Intermediate, PriorityLevel.Critical, TopicStatus.Learning, 130, "Structural typing, discriminated unions, generic constraints, and type narrowing.", now.AddDays(-6)),

            // Backend Development
            CreateTopic("C# Interfaces & Contracts", "csharp-interfaces", "csharp", DifficultyLevel.Intermediate, PriorityLevel.Critical, TopicStatus.Mastered, 95, "Decoupling implementations, explicit interface implementation, and testability.", now.AddDays(-17), now.AddDays(-14)),
            CreateTopic("C# Generics & LINQ", "csharp-generics-linq", "csharp", DifficultyLevel.Intermediate, PriorityLevel.Critical, TopicStatus.Mastered, 140, "Deferred execution, lambda expressions, projections, filtering, and generic type safety.", now.AddDays(-15), now.AddDays(-11)),
            CreateTopic("C# Async/Await & Tasks", "csharp-async-await", "csharp", DifficultyLevel.Intermediate, PriorityLevel.Critical, TopicStatus.RevisionDue, 135, "Non-blocking I/O, Task state machines, CancellationToken propagation, avoiding deadlocks.", now.AddDays(-12)),
            CreateTopic("Dependency Injection & Lifetimes", "dependency-injection", "dotnet", DifficultyLevel.Intermediate, PriorityLevel.Critical, TopicStatus.Mastered, 110, "Transient, Scoped, and Singleton lifetimes, constructor injection, and captive dependency pitfalls.", now.AddDays(-11), now.AddDays(-7)),
            CreateTopic("ASP.NET Core Middleware", "aspnet-core-middleware", "aspnet-core", DifficultyLevel.Intermediate, PriorityLevel.Critical, TopicStatus.Learning, 100, "Request pipeline ordering, short-circuiting, terminal vs delegating middleware, custom exception middleware.", now.AddDays(-5)),
            CreateTopic("HTTP Methods & REST API Design", "http-methods-rest-api", "web-api", DifficultyLevel.Beginner, PriorityLevel.Critical, TopicStatus.Mastered, 105, "Idempotency, resource nouns, status code semantics (200/201/204/400/404/409), and pagination.", now.AddDays(-10), now.AddDays(-6)),
            CreateTopic("DTOs & Model Validation", "dtos-model-validation", "web-api", DifficultyLevel.Intermediate, PriorityLevel.High, TopicStatus.Learning, 90, "Decoupling persistence entities from API contracts, DataAnnotations, and ProblemDetails responses.", now.AddDays(-4)),

            // Database Engineering
            CreateTopic("SQL Joins & Aggregations", "sql-joins", "sql", DifficultyLevel.Beginner, PriorityLevel.Critical, TopicStatus.Mastered, 120, "INNER, LEFT, RIGHT, FULL, and CROSS joins, GROUP BY, HAVING, and NULL semantics.", now.AddDays(-16), now.AddDays(-12)),
            CreateTopic("SQL Relationships & Constraints", "sql-relationships", "sql", DifficultyLevel.Intermediate, PriorityLevel.Critical, TopicStatus.Mastered, 110, "1:1, 1:N, M:N join tables, foreign key cascades, unique constraints, and normalization.", now.AddDays(-14), now.AddDays(-10)),
            CreateTopic("SQL Views", "sql-views", "sql-server", DifficultyLevel.Intermediate, PriorityLevel.High, TopicStatus.RevisionDue, 80, "Virtual query abstractions, security boundaries, indexed views, and updatability rules.", now.AddDays(-9)),
            CreateTopic("Stored Procedures", "stored-procedures", "sql-server", DifficultyLevel.Intermediate, PriorityLevel.Medium, TopicStatus.Learning, 100, "Parameterized T-SQL execution plans, transactions, output parameters, and trade-offs vs ORM queries.", now.AddDays(-4)),
            CreateTopic("SQL Triggers", "sql-triggers", "sql-server", DifficultyLevel.Advanced, PriorityLevel.Medium, TopicStatus.NeedsPractice, 95, "AFTER and INSTEAD OF triggers, virtual inserted/deleted tables, and hidden side-effect risks.", now.AddDays(-6)),
            CreateTopic("SQL Indexes & Query Plans", "sql-indexes-query-plans", "sql-server", DifficultyLevel.Advanced, PriorityLevel.High, TopicStatus.NotStarted, 140, "Clustered vs non-clustered B-tree indexes, covering indexes, sargability, and seek vs scan."),
            CreateTopic("EF Core DbContext & Migrations", "ef-core-migrations", "ef-core", DifficultyLevel.Intermediate, PriorityLevel.Critical, TopicStatus.Learning, 120, "Unit-of-Work DbContext lifecycle, Fluent API configuration, schema migrations, and seeding.", now.AddDays(-5)),
            CreateTopic("EF Core Navigation Properties", "ef-core-navigation-properties", "ef-core", DifficultyLevel.Intermediate, PriorityLevel.Critical, TopicStatus.NeedsPractice, 115, "Eager loading (.Include), explicit projections (.Select), cycle prevention, and cascade delete rules.", now.AddDays(-5)),
            CreateTopic("EF Core Query Performance", "ef-core-query-performance", "ef-core", DifficultyLevel.Advanced, PriorityLevel.High, TopicStatus.NotStarted, 125, "AsNoTracking, N+1 query elimination, split queries, and raw SQL interop."),

            // Frameworks & Libraries
            CreateTopic("React Components & Props", "react-components", "react", DifficultyLevel.Beginner, PriorityLevel.Critical, TopicStatus.Mastered, 110, "Composable functional components, unidirectional data flow, keys, and conditional rendering.", now.AddDays(-9), now.AddDays(-4)),
            CreateTopic("React Hooks & State Management", "react-hooks-state", "react", DifficultyLevel.Intermediate, PriorityLevel.Critical, TopicStatus.Learning, 140, "useState, useEffect synchronization, useMemo/useCallback trade-offs, and custom hooks.", now.AddDays(-3)),
            CreateTopic("React Router & SPA Navigation", "react-router-navigation", "react", DifficultyLevel.Intermediate, PriorityLevel.High, TopicStatus.NotStarted, 90, "Nested layouts, URL search parameters, route loaders, and protected views."),
            CreateTopic("JWT Authentication", "jwt-authentication", "auth-security", DifficultyLevel.Intermediate, PriorityLevel.High, TopicStatus.NotStarted, 130, "Claims-based identity, signing keys, access/refresh token flows, and ASP.NET Core bearer auth."),
            CreateTopic("Role-Based Authorization", "role-based-authorization", "auth-security", DifficultyLevel.Intermediate, PriorityLevel.High, TopicStatus.NotStarted, 100, "Policies, claims requirements, resource-based authorization, and least privilege."),

            // Software Engineering Fundamentals
            CreateTopic("SOLID Design Principles", "solid-principles", "architecture-principles", DifficultyLevel.Intermediate, PriorityLevel.High, TopicStatus.Learning, 115, "Single Responsibility, Open/Closed, Liskov Substitution, Interface Segregation, Dependency Inversion.", now.AddDays(-7)),
            CreateTopic("Clean Architecture", "clean-architecture", "architecture-principles", DifficultyLevel.Advanced, PriorityLevel.High, TopicStatus.NotStarted, 150, "Domain-centric dependency direction, application services, infrastructure adapters, and maintainability."),
            CreateTopic("Automated Testing with xUnit", "automated-testing-xunit", "testing-debugging", DifficultyLevel.Intermediate, PriorityLevel.High, TopicStatus.NotStarted, 130, "Arrange-Act-Assert, unit vs WebApplicationFactory integration tests, assertions, and fixtures."),
            CreateTopic("Systematic Debugging", "systematic-debugging", "testing-debugging", DifficultyLevel.Beginner, PriorityLevel.High, TopicStatus.Learning, 75, "Breakpoints, call stacks, structured logs, network inspection, and minimal reproductions.", now.AddDays(-8)),

            // DevOps & Deployment
            CreateTopic("Dockerfiles & Docker Compose", "docker-containers", "docker", DifficultyLevel.Intermediate, PriorityLevel.Medium, TopicStatus.NotStarted, 130, "Multi-stage .NET & Vite builds, container networking, persistent SQL Server volumes."),
            CreateTopic("CI/CD & Production Deployment", "cicd-production-deployment", "cicd-deployment", DifficultyLevel.Intermediate, PriorityLevel.Medium, TopicStatus.NotStarted, 120, "GitHub Actions workflows, automated test gates, environment variables, and health checks."),

            // Tools & Ecosystem
            CreateTopic("Git Branching & Workflows", "git-branching-workflows", "git", DifficultyLevel.Beginner, PriorityLevel.High, TopicStatus.Mastered, 80, "Feature branches, atomic commits, pull requests, stash, and clean merge/rebase history.", now.AddDays(-22), now.AddDays(-20))
        };

        db.Topics.AddRange(topics);
        await db.SaveChangesAsync();

        Topic Top(string slug) => topics.First(t => t.Slug == slug);

        // 5. TOPIC RELATIONSHIPS (Hive Mind Knowledge Universe connections!)
        TopicRelationship Rel(string srcSlug, string dstSlug, TopicRelationshipType type, string label, int strength = 3) => new()
        {
            SourceTopicId = Top(srcSlug).Id,
            TargetTopicId = Top(dstSlug).Id,
            RelationshipType = type,
            Label = label,
            Strength = strength,
            CreatedAtUtc = now.AddDays(-15)
        };

        var relationships = new List<TopicRelationship>
        {
            // Core Programming & OOP
            Rel("variables-data-types", "control-flow-loops", TopicRelationshipType.Prerequisite, "enables", 4),
            Rel("control-flow-loops", "functions-pure-logic", TopicRelationshipType.Prerequisite, "enables", 4),
            Rel("functions-pure-logic", "csharp-classes-oop", TopicRelationshipType.Prerequisite, "foundation", 5),
            Rel("csharp-classes-oop", "csharp-interfaces", TopicRelationshipType.Implements, "implements OOP contracts", 5),
            Rel("csharp-classes-oop", "data-structures-hashing", TopicRelationshipType.Prerequisite, "foundation", 3),
            Rel("data-structures-hashing", "algorithmic-complexity", TopicRelationshipType.RelatedTo, "analyzed by", 4),
            Rel("data-structures-hashing", "csharp-generics-linq", TopicRelationshipType.Prerequisite, "underpins collections", 4),

            // C# & .NET Backend chain
            Rel("csharp-interfaces", "dependency-injection", TopicRelationshipType.Prerequisite, "enables loose coupling", 5),
            Rel("csharp-interfaces", "solid-principles", TopicRelationshipType.Implements, "ISP & DIP foundation", 4),
            Rel("csharp-generics-linq", "ef-core-migrations", TopicRelationshipType.Prerequisite, "query syntax", 4),
            Rel("csharp-generics-linq", "ef-core-query-performance", TopicRelationshipType.Uses, "expression trees", 4),
            Rel("csharp-async-await", "aspnet-core-middleware", TopicRelationshipType.AppliedIn, "used in pipeline", 5),
            Rel("csharp-async-await", "javascript-promises", TopicRelationshipType.RelatedTo, "parallel async model", 4),
            Rel("dependency-injection", "aspnet-core-middleware", TopicRelationshipType.Prerequisite, "resolves services", 5),
            Rel("dependency-injection", "ef-core-migrations", TopicRelationshipType.Uses, "scoped DbContext", 4),
            Rel("dependency-injection", "clean-architecture", TopicRelationshipType.Prerequisite, "wires boundaries", 4),
            Rel("dependency-injection", "automated-testing-xunit", TopicRelationshipType.AppliedIn, "enables test doubles", 4),
            Rel("http-methods-rest-api", "aspnet-core-middleware", TopicRelationshipType.RelatedTo, "HTTP transport", 4),
            Rel("http-methods-rest-api", "dtos-model-validation", TopicRelationshipType.Prerequisite, "API contracts", 5),
            Rel("http-methods-rest-api", "jwt-authentication", TopicRelationshipType.Prerequisite, "Bearer headers", 4),
            Rel("jwt-authentication", "role-based-authorization", TopicRelationshipType.Prerequisite, "provides claims", 5),

            // Cross-sector Frontend <-> Backend bridges
            Rel("javascript-fetch-api", "http-methods-rest-api", TopicRelationshipType.Uses, "consumes REST endpoints", 5),
            Rel("javascript-promises", "javascript-fetch-api", TopicRelationshipType.Prerequisite, "resolves async responses", 5),
            Rel("typescript-interfaces-generics", "dtos-model-validation", TopicRelationshipType.RelatedTo, "mirrors API contracts", 4),
            Rel("typescript-interfaces-generics", "csharp-generics-linq", TopicRelationshipType.RelatedTo, "shared generic concepts", 3),
            Rel("react-components", "semantic-html5", TopicRelationshipType.Uses, "uses DOM structure", 5),
            Rel("css-flexbox-grid", "responsive-design", TopicRelationshipType.Prerequisite, "enables fluid layouts", 5),
            Rel("responsive-design", "react-components", TopicRelationshipType.AppliedIn, "styles UI components", 4),
            Rel("typescript-interfaces-generics", "react-components", TopicRelationshipType.AppliedIn, "types component props", 5),
            Rel("react-components", "react-hooks-state", TopicRelationshipType.Prerequisite, "adds stateful lifecycle", 5),
            Rel("javascript-fetch-api", "react-hooks-state", TopicRelationshipType.AppliedIn, "fetches server state", 4),
            Rel("react-hooks-state", "react-router-navigation", TopicRelationshipType.Prerequisite, "manages route state", 4),

            // Database & EF Core cross-sector bridges
            Rel("sql-joins", "sql-views", TopicRelationshipType.Prerequisite, "encapsulates multi-table queries", 5),
            Rel("sql-joins", "ef-core-navigation-properties", TopicRelationshipType.RelatedTo, "translates relational joins", 5),
            Rel("sql-relationships", "ef-core-navigation-properties", TopicRelationshipType.Implements, "maps foreign keys", 5),
            Rel("sql-relationships", "ef-core-migrations", TopicRelationshipType.Prerequisite, "schema modeling", 5),
            Rel("sql-views", "stored-procedures", TopicRelationshipType.AlternativeTo, "read abstraction vs procedural logic", 3),
            Rel("stored-procedures", "sql-triggers", TopicRelationshipType.RelatedTo, "T-SQL programmability", 3),
            Rel("sql-joins", "sql-indexes-query-plans", TopicRelationshipType.Prerequisite, "optimizes join seeks", 4),
            Rel("sql-indexes-query-plans", "ef-core-query-performance", TopicRelationshipType.Prerequisite, "execution plan tuning", 5),
            Rel("ef-core-migrations", "ef-core-navigation-properties", TopicRelationshipType.Prerequisite, "configures relationships", 5),
            Rel("ef-core-navigation-properties", "dtos-model-validation", TopicRelationshipType.AppliedIn, "projected into DTOs", 4),

            // Engineering, DevOps & Tooling bridges
            Rel("solid-principles", "clean-architecture", TopicRelationshipType.Prerequisite, "architectural foundation", 5),
            Rel("aspnet-core-middleware", "automated-testing-xunit", TopicRelationshipType.AppliedIn, "integration tested via", 4),
            Rel("git-branching-workflows", "cicd-production-deployment", TopicRelationshipType.Prerequisite, "triggers pipelines", 4),
            Rel("docker-containers", "cicd-production-deployment", TopicRelationshipType.Prerequisite, "packages runtime artifacts", 5)
        };
        db.TopicRelationships.AddRange(relationships);
        await db.SaveChangesAsync();

        // 6. LEARNING PATHS (Referencing central Topic records without duplication)
        var fullStackPath = new LearningPath
        {
            Name = ".NET Full-Stack Developer Master Roadmap",
            Description = "Structured end-to-end engineering sequence from C# & SQL foundations to ASP.NET Core Web APIs, EF Core, React + TypeScript, and production deployment.",
            TargetRole = ".NET Full-Stack Developer",
            IsPredefined = true,
            IsActive = true,
            EstimatedHours = 48
        };
        var dataPath = new LearningPath
        {
            Name = "SQL Server & EF Core Data Engineering Track",
            Description = "Deep dive into relational modeling, joins, views, triggers, execution plans, and high-performance Entity Framework Core.",
            TargetRole = "Backend / Data Engineer",
            IsPredefined = true,
            IsActive = false,
            EstimatedHours = 18
        };
        var frontendPath = new LearningPath
        {
            Name = "Modern React & TypeScript UI Architecture",
            Description = "Master semantic HTML, responsive CSS systems, async JavaScript, strict TypeScript, and composable React applications.",
            TargetRole = "Frontend / Full-Stack Engineer",
            IsPredefined = true,
            IsActive = false,
            EstimatedHours = 16
        };
        db.LearningPaths.AddRange(fullStackPath, dataPath, frontendPath);
        await db.SaveChangesAsync();

        var fullStackSteps = new (string slug, string stage)[]
        {
            ("variables-data-types", "Stage 1: Programming & Git Foundations"),
            ("control-flow-loops", "Stage 1: Programming & Git Foundations"),
            ("functions-pure-logic", "Stage 1: Programming & Git Foundations"),
            ("git-branching-workflows", "Stage 1: Programming & Git Foundations"),
            ("csharp-classes-oop", "Stage 2: Modern C# & Core Architecture"),
            ("csharp-interfaces", "Stage 2: Modern C# & Core Architecture"),
            ("csharp-generics-linq", "Stage 2: Modern C# & Core Architecture"),
            ("csharp-async-await", "Stage 2: Modern C# & Core Architecture"),
            ("solid-principles", "Stage 2: Modern C# & Core Architecture"),
            ("sql-joins", "Stage 3: SQL Server & EF Core Persistence"),
            ("sql-relationships", "Stage 3: SQL Server & EF Core Persistence"),
            ("sql-views", "Stage 3: SQL Server & EF Core Persistence"),
            ("ef-core-migrations", "Stage 3: SQL Server & EF Core Persistence"),
            ("ef-core-navigation-properties", "Stage 3: SQL Server & EF Core Persistence"),
            ("dependency-injection", "Stage 4: ASP.NET Core Web APIs"),
            ("http-methods-rest-api", "Stage 4: ASP.NET Core Web APIs"),
            ("aspnet-core-middleware", "Stage 4: ASP.NET Core Web APIs"),
            ("dtos-model-validation", "Stage 4: ASP.NET Core Web APIs"),
            ("jwt-authentication", "Stage 4: ASP.NET Core Web APIs"),
            ("semantic-html5", "Stage 5: React & TypeScript Frontend"),
            ("css-flexbox-grid", "Stage 5: React & TypeScript Frontend"),
            ("responsive-design", "Stage 5: React & TypeScript Frontend"),
            ("javascript-promises", "Stage 5: React & TypeScript Frontend"),
            ("javascript-fetch-api", "Stage 5: React & TypeScript Frontend"),
            ("typescript-interfaces-generics", "Stage 5: React & TypeScript Frontend"),
            ("react-components", "Stage 5: React & TypeScript Frontend"),
            ("react-hooks-state", "Stage 5: React & TypeScript Frontend"),
            ("react-router-navigation", "Stage 5: React & TypeScript Frontend"),
            ("automated-testing-xunit", "Stage 6: Quality, Containers & Delivery"),
            ("clean-architecture", "Stage 6: Quality, Containers & Delivery"),
            ("docker-containers", "Stage 6: Quality, Containers & Delivery"),
            ("cicd-production-deployment", "Stage 6: Quality, Containers & Delivery")
        };

        for (var i = 0; i < fullStackSteps.Length; i++)
        {
            db.LearningPathTopics.Add(new LearningPathTopic
            {
                LearningPathId = fullStackPath.Id,
                TopicId = Top(fullStackSteps[i].slug).Id,
                StageTitle = fullStackSteps[i].stage,
                OrderIndex = i + 1,
                IsRequired = true
            });
        }

        var dataSteps = new[] { "sql-joins", "sql-relationships", "sql-views", "stored-procedures", "sql-triggers", "sql-indexes-query-plans", "ef-core-migrations", "ef-core-navigation-properties", "ef-core-query-performance" };
        for (var i = 0; i < dataSteps.Length; i++)
        {
            db.LearningPathTopics.Add(new LearningPathTopic
            {
                LearningPathId = dataPath.Id,
                TopicId = Top(dataSteps[i]).Id,
                StageTitle = i < 6 ? "SQL Server Mastery" : "Entity Framework Core Internals",
                OrderIndex = i + 1,
                IsRequired = true
            });
        }

        var frontendSteps = new[] { "semantic-html5", "css-flexbox-grid", "responsive-design", "javascript-promises", "javascript-fetch-api", "typescript-interfaces-generics", "react-components", "react-hooks-state", "react-router-navigation" };
        for (var i = 0; i < frontendSteps.Length; i++)
        {
            db.LearningPathTopics.Add(new LearningPathTopic
            {
                LearningPathId = frontendPath.Id,
                TopicId = Top(frontendSteps[i]).Id,
                StageTitle = i < 3 ? "Markup & Layout" : i < 6 ? "Async JS & TypeScript" : "React Application Architecture",
                OrderIndex = i + 1,
                IsRequired = true
            });
        }
        await db.SaveChangesAsync();

        // 7. DEMONSTRATION PROJECTS (IsDemo = true)
        var trackerProject = new Project
        {
            Name = "PulseTrack — .NET + React Issue Tracker",
            ProjectType = ProjectCategory.PortfolioProject,
            Description = "Full-stack engineering tracker with ASP.NET Core Web API, SQL Server + EF Core migrations, Kanban workflow, and typed React client.",
            Objectives = "Demonstrate clean DTO boundaries, EF Core relational modeling, middleware error handling, and responsive React state synchronization.",
            TechnologyStack = "C#, ASP.NET Core 10, EF Core, SQL Server, React, TypeScript, CSS Grid",
            Features = "- RESTful issue & sprint endpoints\n- Centralized ProblemDetails exception middleware\n- Optimistic Kanban column transitions\n- Filtered SQL queries via LINQ projections",
            Requirements = "Zero entity leakage in controllers, relational foreign key integrity, keyboard-accessible UI.",
            StartDateUtc = now.AddDays(-12),
            TargetCompletionDateUtc = now.AddDays(9),
            Status = ProjectStatus.InProgress,
            ManualProgressPercent = 60,
            GitHubUrl = "https://github.com/example/pulsetrack-dotnet-react",
            BugsAndSolutions = "Encountered JSON cycle serialization error when returning EF entities directly -> Resolved by projecting to explicit Response DTOs and disabling circular references.",
            LessonsLearned = "Explicit DTO projections simultaneously solved serialization cycles and eliminated N+1 lazy loading surprises.",
            IsDemo = true,
            CreatedAtUtc = now.AddDays(-12),
            UpdatedAtUtc = now.AddDays(-1)
        };

        var sqlLabProject = new Project
        {
            Name = "SQL Reporting Views & Trigger Audit Lab",
            ProjectType = ProjectCategory.CodingExercise,
            Description = "Hands-on T-SQL schema exercise comparing reporting views, stored procedures, and audit table triggers on an orders dataset.",
            Objectives = "Benchmark read views and test multi-row trigger edge cases in SQL Server LocalDB.",
            TechnologyStack = "SQL, SQL Server, T-SQL",
            Features = "- Monthly revenue reporting view\n- Multi-row AFTER UPDATE audit trigger using inserted/deleted sets",
            Requirements = "Must handle batch updates affecting 100+ rows without scalar variable bugs.",
            StartDateUtc = now.AddDays(-9),
            TargetCompletionDateUtc = now.AddDays(-5),
            ActualCompletionDateUtc = now.AddDays(-5),
            Status = ProjectStatus.Completed,
            ManualProgressPercent = 100,
            BugsAndSolutions = "Initial trigger assumed single-row update (`SELECT @id = Id FROM inserted`) -> Fixed by joining `inserted` and `deleted` as set-based operations.",
            LessonsLearned = "SQL Server triggers fire once per statement, never once per row.",
            IsDemo = true,
            CreatedAtUtc = now.AddDays(-9),
            UpdatedAtUtc = now.AddDays(-5)
        };

        db.Projects.AddRange(trackerProject, sqlLabProject);
        await db.SaveChangesAsync();

        var pTasks = new List<ProjectTask>
        {
            new() { ProjectId = trackerProject.Id, Title = "Design normalized SQL Server schema & EF Core DbContext", Description = "Configure foreign keys and run InitialCreate migration.", KanbanStatus = KanbanTaskStatus.Done, Priority = PriorityLevel.Critical, OrderIndex = 1, CompletedAtUtc = now.AddDays(-10) },
            new() { ProjectId = trackerProject.Id, Title = "Build RESTful IssuesController with validated DTOs", Description = "Implement GET/POST/PUT/DELETE with HTTP 201 and 400 validation.", KanbanStatus = KanbanTaskStatus.Done, Priority = PriorityLevel.High, OrderIndex = 2, CompletedAtUtc = now.AddDays(-7) },
            new() { ProjectId = trackerProject.Id, Title = "Implement global exception handling middleware", Description = "Return structured JSON errors with correlation trace IDs.", KanbanStatus = KanbanTaskStatus.Doing, Priority = PriorityLevel.High, DeadlineUtc = now.AddDays(2), OrderIndex = 3 },
            new() { ProjectId = trackerProject.Id, Title = "Connect React Kanban board via typed Fetch client", Description = "Wire status transitions and loading/error states.", KanbanStatus = KanbanTaskStatus.Doing, Priority = PriorityLevel.High, DeadlineUtc = now.AddDays(4), OrderIndex = 4 },
            new() { ProjectId = trackerProject.Id, Title = "Write xUnit integration tests for ticket workflows", Description = "Verify CRUD persistence and validation status codes.", KanbanStatus = KanbanTaskStatus.ToDo, Priority = PriorityLevel.Medium, DeadlineUtc = now.AddDays(8), OrderIndex = 5 }
        };
        db.ProjectTasks.AddRange(pTasks);

        db.ProjectTopics.AddRange(
            new ProjectTopic { ProjectId = trackerProject.Id, TopicId = Top("dependency-injection").Id, ApplicationLevel = TopicApplicationLevel.Applied, SkillsDemonstrated = "Registered scoped DbContext and domain services via constructor injection." },
            new ProjectTopic { ProjectId = trackerProject.Id, TopicId = Top("http-methods-rest-api").Id, ApplicationLevel = TopicApplicationLevel.Applied, SkillsDemonstrated = "Designed resource endpoints with proper 201 Created and 204 NoContent semantics." },
            new ProjectTopic { ProjectId = trackerProject.Id, TopicId = Top("ef-core-migrations").Id, ApplicationLevel = TopicApplicationLevel.Applied, SkillsDemonstrated = "Created Fluent API constraints and applied SQL Server migrations." },
            new ProjectTopic { ProjectId = trackerProject.Id, TopicId = Top("react-components").Id, ApplicationLevel = TopicApplicationLevel.Applied, SkillsDemonstrated = "Built reusable KanbanCard and FilterToolbar components." },
            new ProjectTopic { ProjectId = trackerProject.Id, TopicId = Top("aspnet-core-middleware").Id, ApplicationLevel = TopicApplicationLevel.Practiced, SkillsDemonstrated = "Drafting custom exception handling middleware in pipeline." },
            new ProjectTopic { ProjectId = trackerProject.Id, TopicId = Top("ef-core-navigation-properties").Id, ApplicationLevel = TopicApplicationLevel.Studied, SkillsDemonstrated = "Reviewing DTO Select projection vs Include eager loading." },
            new ProjectTopic { ProjectId = sqlLabProject.Id, TopicId = Top("sql-joins").Id, ApplicationLevel = TopicApplicationLevel.Applied, SkillsDemonstrated = "Multi-table LEFT JOIN reporting aggregations." },
            new ProjectTopic { ProjectId = sqlLabProject.Id, TopicId = Top("sql-views").Id, ApplicationLevel = TopicApplicationLevel.Applied, SkillsDemonstrated = "Created read-only reporting view over normalized order tables." },
            new ProjectTopic { ProjectId = sqlLabProject.Id, TopicId = Top("sql-triggers").Id, ApplicationLevel = TopicApplicationLevel.Practiced, SkillsDemonstrated = "Tested AFTER UPDATE set-based audit logging." }
        );
        await db.SaveChangesAsync();

        // 8. DEMONSTRATION STUDY SESSIONS (Synchronized with Topic.ActualStudyMinutes!)
        var demoSessions = new (int daysAgo, int mins, StudySessionType sType, string techSlug, int? projId, int focus, string notes, string outcome, string[] topicSlugs)[]
        {
            (6, 90, StudySessionType.Learning, "sql-server", sqlLabProject.Id, 4, "Explored SQL Views vs inline table-valued functions and practiced multi-row trigger semantics.", "Created 2 reporting views and documented set-based trigger rule.", new[] { "sql-views", "sql-triggers" }),
            (5, 80, StudySessionType.Learning, "dotnet", null, 5, "Deep dive into ServiceCollection lifetimes: Transient, Scoped, Singleton, and why injecting Scoped into Singleton causes captive dependencies.", "Built small console verification of scope disposal.", new[] { "dependency-injection", "csharp-interfaces" }),
            (3, 95, StudySessionType.ProjectDevelopment, "web-api", trackerProject.Id, 5, "Implemented REST endpoints and EF Core migrations for PulseTrack project.", "All CRUD endpoints returning clean DTOs.", new[] { "http-methods-rest-api", "ef-core-migrations", "dtos-model-validation" }),
            (2, 70, StudySessionType.CodingImplementation, "react", trackerProject.Id, 4, "Typed React components with TypeScript interfaces and connected Fetch API client.", "Kanban cards rendering live API records.", new[] { "react-components", "typescript-interfaces-generics", "javascript-fetch-api" }),
            (1, 65, StudySessionType.PracticeAssessment, "ef-core", null, 3, "Practiced EF Core navigation property loading strategies and hit circular serialization + tracking subtleties.", "Identified weak area on collection projections; scheduled extra practice.", new[] { "ef-core-navigation-properties" }),
            (0, 50, StudySessionType.Learning, "aspnet-core", trackerProject.Id, 5, "Studied ASP.NET Core middleware ordering and short-circuiting delegates (`app.Use` vs `app.Run`).", "Mapped full request pipeline diagram in journal.", new[] { "aspnet-core-middleware" })
        };

        foreach (var ds in demoSessions)
        {
            var startUtc = now.Date.AddDays(-ds.daysAgo).AddHours(14);
            var session = new StudySession
            {
                SessionDateUtc = startUtc.Date,
                StartTimeUtc = startUtc,
                EndTimeUtc = startUtc.AddMinutes(ds.mins),
                DurationMinutes = ds.mins,
                TimerModeUsed = TimerMode.Pomodoro,
                SessionType = ds.sType,
                TechnologyId = T(ds.techSlug).Id,
                ProjectId = ds.projId,
                FocusRating = ds.focus,
                Notes = ds.notes,
                Outcome = ds.outcome,
                IsManualEntry = false,
                IsDemo = true,
                CreatedAtUtc = startUtc.AddMinutes(ds.mins)
            };
            db.StudySessions.Add(session);
            await db.SaveChangesAsync();

            var perTopic = Math.Max(1, ds.mins / ds.topicSlugs.Length);
            var remainder = ds.mins - (perTopic * ds.topicSlugs.Length);

            for (var idx = 0; idx < ds.topicSlugs.Length; idx++)
            {
                var topic = Top(ds.topicSlugs[idx]);
                var alloc = perTopic + (idx == 0 ? remainder : 0);
                db.SessionTopics.Add(new SessionTopic
                {
                    StudySessionId = session.Id,
                    TopicId = topic.Id,
                    AllocatedMinutes = alloc
                });
                topic.ActualStudyMinutes += alloc;
            }
            await db.SaveChangesAsync();
        }

        // Also credit historical baseline minutes to earlier mastered topics via a clean summary session
        var foundationSession = new StudySession
        {
            SessionDateUtc = now.Date.AddDays(-14),
            StartTimeUtc = now.Date.AddDays(-14).AddHours(10),
            EndTimeUtc = now.Date.AddDays(-14).AddHours(13),
            DurationMinutes = 180,
            TimerModeUsed = TimerMode.Countdown,
            SessionType = StudySessionType.Learning,
            TechnologyId = T("csharp").Id,
            FocusRating = 4,
            Notes = "Consolidated C# OOP, LINQ deferred execution, SQL Joins, and Flexbox/Grid fundamentals.",
            Outcome = "Completed foundational exercises across C#, SQL, and CSS.",
            IsManualEntry = true,
            IsDemo = true,
            CreatedAtUtc = now.Date.AddDays(-14).AddHours(13)
        };
        db.StudySessions.Add(foundationSession);
        await db.SaveChangesAsync();

        var foundationSlugs = new[] { "csharp-classes-oop", "csharp-generics-linq", "sql-joins", "css-flexbox-grid" };
        foreach (var slug in foundationSlugs)
        {
            var topic = Top(slug);
            db.SessionTopics.Add(new SessionTopic { StudySessionId = foundationSession.Id, TopicId = topic.Id, AllocatedMinutes = 45 });
            topic.ActualStudyMinutes += 45;
        }
        await db.SaveChangesAsync();

        // 9. DEMONSTRATION KNOWLEDGE JOURNAL ENTRIES WITH VERSION HISTORY
        var sqlViewsJournal = new JournalEntry
        {
            TopicId = Top("sql-views").Id,
            Title = "SQL Views — Virtual Tables & Clean Query Boundaries",
            EntryMode = "Structured",
            PersonalExplanation = "A **SQL View** is a named, saved `SELECT` query stored in the database catalog that behaves like a virtual table. By default, a standard view stores **zero row data** on disk — SQL Server expands the view's definition into the outer query's execution plan at runtime.",
            HowItWorks = "When you query `SELECT * FROM vw_ActiveCustomerTotals WHERE TotalSpent > 500`, the SQL Server query optimizer merges your `WHERE` predicate with the underlying `SELECT` statement inside the view (predicate pushdown) and generates a single unified execution plan against the base tables.",
            WhyItIsUsed = "- **Encapsulating complex joins** so application queries stay readable.\n- **Column/row-level security** by granting `SELECT` on a view while revoking direct access to sensitive salary/PII columns on the base table.\n- **Backward compatibility** when refactoring underlying schemas.",
            PracticalExamples = "Exposing a `vw_TopicStudySummary` view for BI reporting without duplicating aggregate logic across five reports.",
            CodeExamples = "```sql\nCREATE OR ALTER VIEW dbo.vw_ProjectHealth AS\nSELECT \n    p.Id AS ProjectId,\n    p.Name,\n    COUNT(t.Id) AS TotalTasks,\n    SUM(CASE WHEN t.KanbanStatus = 'Done' THEN 1 ELSE 0 END) AS CompletedTasks\nFROM dbo.Projects p\nLEFT JOIN dbo.ProjectTasks t ON t.ProjectId = p.Id\nGROUP BY p.Id, p.Name;\n```",
            CommonMistakes = "1. Nesting views inside views 3-4 layers deep, causing massive hidden joins in the execution plan.\n2. Expecting `ORDER BY` to be allowed in a view without `TOP` or `OFFSET`.\n3. Assuming a standard view caches results (only **Indexed Views** `WITH SCHEMABINDING` materialize storage).",
            ConfusingAreas = "Exact rules around when inserting/updating through a multi-table view succeeds vs requires an `INSTEAD OF` trigger.",
            Questions = "When does an Indexed View hurt `INSERT`/`UPDATE` throughput on high-write OLTP tables?",
            KeyTakeaways = "Treat views as clean relational interfaces — great for read encapsulation and security boundaries, dangerous when deeply nested.",
            SelfEvaluationRating = 4,
            RelatedTopicIdsJson = JsonSerializer.Serialize(new[] { Top("sql-joins").Id, Top("stored-procedures").Id }),
            CurrentVersionNumber = 2,
            IsDemo = true,
            CreatedAtUtc = now.AddDays(-8),
            UpdatedAtUtc = now.AddDays(-6)
        };
        db.JournalEntries.Add(sqlViewsJournal);
        await db.SaveChangesAsync();

        db.JournalVersions.AddRange(
            new JournalVersion
            {
                JournalEntryId = sqlViewsJournal.Id,
                VersionNumber = 1,
                Title = "SQL Views — Initial Notes",
                SnapshotMarkdown = "## Personal Explanation\nA SQL View is a saved SELECT query that acts like a virtual table so we don't repeat long JOINs.",
                SnapshotJson = JsonSerializer.Serialize(new { PersonalExplanation = "A SQL View is a saved SELECT query that acts like a virtual table so we don't repeat long JOINs.", SelfEvaluationRating = 2 }),
                SelfEvaluationRating = 2,
                ChangeSummary = "Initial understanding draft",
                CreatedAtUtc = now.AddDays(-8)
            },
            new JournalVersion
            {
                JournalEntryId = sqlViewsJournal.Id,
                VersionNumber = 2,
                Title = sqlViewsJournal.Title,
                SnapshotMarkdown = $"## Personal Explanation\n{sqlViewsJournal.PersonalExplanation}\n\n## How It Works\n{sqlViewsJournal.HowItWorks}\n\n## Code Examples\n{sqlViewsJournal.CodeExamples}",
                SnapshotJson = JsonSerializer.Serialize(new { sqlViewsJournal.PersonalExplanation, sqlViewsJournal.HowItWorks, sqlViewsJournal.CodeExamples, sqlViewsJournal.SelfEvaluationRating }),
                SelfEvaluationRating = 4,
                ChangeSummary = "Added execution plan predicate pushdown, security use case, and Indexed View distinction",
                CreatedAtUtc = now.AddDays(-6)
            }
        );

        var diJournal = new JournalEntry
        {
            TopicId = Top("dependency-injection").Id,
            Title = "Dependency Injection & Service Lifetimes in .NET",
            EntryMode = "Structured",
            PersonalExplanation = "Dependency Injection flips object creation upside-down: instead of a controller calling `new SqlOrderRepository()`, it declares `IOrderRepository` in its constructor and lets the .NET IoC container construct and dispose the dependency graph automatically.",
            HowItWorks = "At startup, `builder.Services.AddScoped<IOrderService, OrderService>()` registers a recipe. Per HTTP request, ASP.NET Core creates an `IServiceScope`, resolves the controller's constructor tree, shares `Scoped` instances within that single request, and disposes `IDisposable` services at the end of the request.",
            WhyItIsUsed = "Decouples high-level policy from low-level details, centralizes lifetime management (like `DbContext`), and makes unit/integration testing effortless.",
            CodeExamples = "```csharp\nbuilder.Services.AddDbContext<AppDbContext>(opt => opt.UseSqlServer(connStr)); // Scoped\nbuilder.Services.AddScoped<ITopicService, TopicService>();\nbuilder.Services.AddSingleton<ISystemClock, UtcSystemClock>();\n```",
            CommonMistakes = "**Captive Dependency**: Injecting a `Scoped` service (like `DbContext`) into a `Singleton` service traps that single `DbContext` in memory forever across concurrent threads!",
            KeyTakeaways = "`Transient` = new every injection; `Scoped` = once per HTTP request; `Singleton` = once per app lifetime. Never inject Scoped into Singleton.",
            SelfEvaluationRating = 5,
            RelatedTopicIdsJson = JsonSerializer.Serialize(new[] { Top("csharp-interfaces").Id, Top("aspnet-core-middleware").Id }),
            CurrentVersionNumber = 1,
            IsDemo = true,
            CreatedAtUtc = now.AddDays(-5),
            UpdatedAtUtc = now.AddDays(-5)
        };
        db.JournalEntries.Add(diJournal);
        await db.SaveChangesAsync();

        db.JournalVersions.Add(new JournalVersion
        {
            JournalEntryId = diJournal.Id,
            VersionNumber = 1,
            Title = diJournal.Title,
            SnapshotMarkdown = $"## Personal Explanation\n{diJournal.PersonalExplanation}\n\n## Key Takeaways\n{diJournal.KeyTakeaways}",
            SnapshotJson = JsonSerializer.Serialize(new { diJournal.PersonalExplanation, diJournal.KeyTakeaways, diJournal.SelfEvaluationRating }),
            SelfEvaluationRating = 5,
            ChangeSummary = "Initial structured entry",
            CreatedAtUtc = now.AddDays(-5)
        });

        var middlewareJournal = new JournalEntry
        {
            TopicId = Top("aspnet-core-middleware").Id,
            Title = "ASP.NET Core Middleware Pipeline Mechanics",
            EntryMode = "Structured",
            PersonalExplanation = "Middleware components form a nested Russian-doll pipeline around every HTTP request. Each component inspects or mutates `HttpContext`, optionally calls `await next(context)`, and then runs post-processing logic as the response unwinds back outward.",
            HowItWorks = "Registration order in `Program.cs` dictates execution order: `UseExceptionHandler` -> `UseCors` -> `UseAuthentication` -> `UseAuthorization` -> `MapControllers`.",
            WhyItIsUsed = "Cross-cutting concerns (logging, error handling, auth, compression) stay completely out of controller actions.",
            CodeExamples = "```csharp\napp.Use(async (context, next) =>\n{\n    var sw = Stopwatch.StartNew();\n    await next(context);\n    logger.LogInformation(\"{Method} {Path} -> {Status} in {Ms}ms\",\n        context.Request.Method, context.Request.Path, context.Response.StatusCode, sw.ElapsedMilliseconds);\n});\n```",
            CommonMistakes = "Placing `UseAuthorization()` before `UseAuthentication()`, or writing to `Response.Body` after an exception when headers were already sent.",
            KeyTakeaways = "Order matters! Exception middleware wraps the outside so it catches everything thrown inside.",
            SelfEvaluationRating = 4,
            RelatedTopicIdsJson = JsonSerializer.Serialize(new[] { Top("dependency-injection").Id, Top("http-methods-rest-api").Id }),
            CurrentVersionNumber = 1,
            IsDemo = true,
            CreatedAtUtc = now.AddDays(-1),
            UpdatedAtUtc = now.AddDays(-1)
        };
        db.JournalEntries.Add(middlewareJournal);
        await db.SaveChangesAsync();

        db.JournalVersions.Add(new JournalVersion
        {
            JournalEntryId = middlewareJournal.Id,
            VersionNumber = 1,
            Title = middlewareJournal.Title,
            SnapshotMarkdown = $"## Personal Explanation\n{middlewareJournal.PersonalExplanation}\n\n## Key Takeaways\n{middlewareJournal.KeyTakeaways}",
            SnapshotJson = JsonSerializer.Serialize(new { middlewareJournal.PersonalExplanation, middlewareJournal.KeyTakeaways }),
            SelfEvaluationRating = 4,
            ChangeSummary = "Initial structured entry",
            CreatedAtUtc = now.AddDays(-1)
        });

        // 10. PRACTICE PROMPTS & PRACTICE RECORDS
        var prompts = new List<PracticePrompt>
        {
            new()
            {
                TopicId = Top("dependency-injection").Id,
                PracticeType = PracticeType.Quiz,
                PromptText = "What happens in ASP.NET Core when a Scoped service (such as EF Core DbContext) is injected directly into a Singleton service constructor?",
                ReferenceAnswer = "It creates a Captive Dependency (and throws an InvalidOperationException when ScopeValidation is enabled in Development), keeping a single DbContext alive across concurrent HTTP requests.",
                OptionsJson = JsonSerializer.Serialize(new[]
                {
                    "ASP.NET Core automatically converts the Singleton into a Scoped service.",
                    "It causes a Captive Dependency error/bug where the Scoped instance is trapped for the app's entire lifetime.",
                    "A fresh DbContext is created on every method call automatically.",
                    "Compilation fails with CS0120."
                }),
                CorrectOptionIndex = 1,
                Difficulty = DifficultyLevel.Intermediate,
                IsDemo = true
            },
            new()
            {
                TopicId = Top("sql-views").Id,
                PracticeType = PracticeType.Flashcard,
                PromptText = "Does a standard SQL Server View store its result set on disk? How does that change with `WITH SCHEMABINDING` + a Unique Clustered Index?",
                ReferenceAnswer = "A standard view stores NO data on disk (it is expanded into the query plan at runtime). Adding `WITH SCHEMABINDING` and a Unique Clustered Index turns it into an **Indexed View**, which materializes and maintains physical storage on disk.",
                Difficulty = DifficultyLevel.Intermediate,
                IsDemo = true
            },
            new()
            {
                TopicId = Top("sql-triggers").Id,
                PracticeType = PracticeType.ScenarioProblem,
                PromptText = "An `AFTER UPDATE` trigger runs `SELECT @OrderId = Id FROM inserted` and logs a single audit row. What bug occurs during `UPDATE Orders SET Status = 'Shipped' WHERE ShipDate = '2026-12-08'` affecting 50 rows?",
                ReferenceAnswer = "SQL Server triggers fire once per statement, NOT once per row! Assigning `@OrderId` captures only 1 arbitrary row out of 50, silently losing 49 audit records. Fix: `INSERT INTO OrderAudit SELECT Id, ... FROM inserted`.",
                Difficulty = DifficultyLevel.Advanced,
                IsDemo = true
            },
            new()
            {
                TopicId = Top("ef-core-navigation-properties").Id,
                PracticeType = PracticeType.ConceptComparison,
                PromptText = "Compare `.Include(t => t.Posts)` eager loading vs `.Select(t => new TopicDto { ... })` projection in EF Core Web APIs.",
                ReferenceAnswer = "`.Include()` loads full tracked entity graphs (risking Cartesian explosion and JSON circular reference errors), whereas `.Select()` translates directly to a slim SQL projection fetching only needed columns without tracking overhead.",
                Difficulty = DifficultyLevel.Intermediate,
                IsDemo = true
            },
            new()
            {
                TopicId = Top("csharp-async-await").Id,
                PracticeType = PracticeType.CodingExercise,
                PromptText = "Refactor a controller method that calls `.Result` on an async HttpClient call and explain why `.Result` / `.Wait()` is dangerous under load.",
                ReferenceAnswer = "Replace `.Result` with `async Task<IActionResult>` and `await client.GetAsync(..., cancellationToken)`. Blocking synchronously wastes thread-pool threads (thread-pool starvation) and can deadlock synchronization contexts.",
                Difficulty = DifficultyLevel.Intermediate,
                IsDemo = true
            },
            new()
            {
                TopicId = Top("react-components").Id,
                PracticeType = PracticeType.ExplainFromMemory,
                PromptText = "Explain from memory why React requires stable, unique `key` props when rendering dynamic arrays — and why using the array index breaks stateful inputs on reorder.",
                ReferenceAnswer = "React uses `key` to match Virtual DOM fibers across renders. If index `0, 1, 2` is used and an item is prepended, index `0` stays `0`, binding old component state/DOM focus to the wrong data item.",
                Difficulty = DifficultyLevel.Beginner,
                IsDemo = true
            }
        };
        db.PracticePrompts.AddRange(prompts);
        await db.SaveChangesAsync();

        db.PracticeRecords.AddRange(
            new PracticeRecord
            {
                TopicId = Top("dependency-injection").Id,
                PracticePromptId = prompts[0].Id,
                PracticeType = PracticeType.Quiz,
                PracticedAtUtc = now.AddDays(-5),
                QuestionOrTask = prompts[0].PromptText,
                UserAnswer = "Selected Option 2: Captive Dependency bug / scope validation exception.",
                Outcome = PracticeOutcome.Passed,
                ObjectiveScorePercent = 100,
                SelfRating = 5,
                Mistakes = "",
                WeakPoints = "",
                Notes = "Solid recall of IServiceScopeFactory workaround when a background worker genuinely needs a scoped DbContext.",
                RecommendedNextAction = "Ready for spaced repetition interval expansion.",
                IsDemo = true
            },
            new PracticeRecord
            {
                TopicId = Top("sql-triggers").Id,
                PracticePromptId = prompts[2].Id,
                PracticeType = PracticeType.ScenarioProblem,
                PracticedAtUtc = now.AddDays(-6),
                QuestionOrTask = prompts[2].PromptText,
                UserAnswer = "Initially thought triggers had `FOR EACH ROW` mode in SQL Server like PostgreSQL/MySQL.",
                Outcome = PracticeOutcome.Failed,
                ObjectiveScorePercent = 35,
                SelfRating = 2,
                Mistakes = "Confused PostgreSQL row-level triggers with T-SQL statement-level triggers.",
                WeakPoints = "Joining `inserted` and `deleted` pseudo-tables on composite keys.",
                Notes = "Need another hands-on T-SQL coding exercise.",
                RecommendedNextAction = "Write a multi-row UPDATE test script in SQL Server LocalDB and verify all audit rows.",
                IsDemo = true
            },
            new PracticeRecord
            {
                TopicId = Top("sql-triggers").Id,
                PracticeType = PracticeType.CodingExercise,
                PracticedAtUtc = now.AddDays(-3),
                QuestionOrTask = "Write an INSTEAD OF DELETE trigger that soft-deletes rows properly across batch statements.",
                UserAnswer = "Used `UPDATE t SET IsDeleted = 1 FROM Topics t INNER JOIN deleted d ON t.Id = d.Id`, forgot composite edge case.",
                Outcome = PracticeOutcome.Partial,
                ObjectiveScorePercent = 65,
                SelfRating = 3,
                Mistakes = "Forgot `SET NOCOUNT ON` inside trigger body which confused EF Core affected-row check!",
                WeakPoints = "Interaction between SQL Triggers and EF Core optimistic concurrency / OUTPUT clause.",
                Notes = "Discovered EF Core `UseSqlOutputClause(false)` requirement when tables have triggers!",
                RecommendedNextAction = "Document EF Core + SQL Trigger OUTPUT clause interaction in Knowledge Journal.",
                IsDemo = true
            },
            new PracticeRecord
            {
                TopicId = Top("ef-core-navigation-properties").Id,
                PracticePromptId = prompts[3].Id,
                PracticeType = PracticeType.ConceptComparison,
                PracticedAtUtc = now.AddDays(-1),
                QuestionOrTask = prompts[3].PromptText,
                UserAnswer = "Explained Include vs Select, but missed AsSplitQuery() for multiple sibling collection includes.",
                Outcome = PracticeOutcome.Partial,
                ObjectiveScorePercent = 60,
                SelfRating = 2,
                Mistakes = "Missed Cartesian explosion math when joining 3 sibling collections.",
                WeakPoints = "Choosing between `.Select()` DTO projection and `.AsSplitQuery()`.",
                Notes = "Practice writing clean projection queries in PulseTrack.",
                RecommendedNextAction = "Refactor PulseTrack repository queries to explicit DTO projections.",
                IsDemo = true
            },
            new PracticeRecord
            {
                TopicId = Top("react-components").Id,
                PracticePromptId = prompts[5].Id,
                PracticeType = PracticeType.ExplainFromMemory,
                PracticedAtUtc = now.AddDays(-2),
                QuestionOrTask = prompts[5].PromptText,
                UserAnswer = "Clearly explained React reconciliation keys and fiber identity preservation.",
                Outcome = PracticeOutcome.Passed,
                ObjectiveScorePercent = null,
                SelfRating = 5,
                Mistakes = "",
                WeakPoints = "",
                Notes = "Verified in Kanban list reordering.",
                RecommendedNextAction = "Advance to React Hooks & effect cleanup.",
                IsDemo = true
            }
        );
        await db.SaveChangesAsync();

        // 11. SPACED REPETITION REVISION SCHEDULES & HISTORY
        db.RevisionSchedules.AddRange(
            // Overdue
            new RevisionSchedule
            {
                TopicId = Top("sql-views").Id,
                CurrentStepIndex = 1,
                CurrentIntervalDays = 3,
                EaseFactor = 2.4,
                LastRevisedAtUtc = now.AddDays(-5),
                NextRevisionDueUtc = now.AddDays(-2),
                LastRecallQuality = 3,
                TotalRevisionsCompleted = 1
            },
            // Due today
            new RevisionSchedule
            {
                TopicId = Top("csharp-async-await").Id,
                CurrentStepIndex = 2,
                CurrentIntervalDays = 7,
                EaseFactor = 2.5,
                LastRevisedAtUtc = now.AddDays(-7),
                NextRevisionDueUtc = now.AddHours(-3),
                LastRecallQuality = 4,
                TotalRevisionsCompleted = 2
            },
            new RevisionSchedule
            {
                TopicId = Top("responsive-design").Id,
                CurrentStepIndex = 1,
                CurrentIntervalDays = 3,
                EaseFactor = 2.3,
                LastRevisedAtUtc = now.AddDays(-3),
                NextRevisionDueUtc = now.AddHours(2),
                LastRecallQuality = 3,
                TotalRevisionsCompleted = 1
            },
            // Struggling / short interval upcoming tomorrow
            new RevisionSchedule
            {
                TopicId = Top("sql-triggers").Id,
                CurrentStepIndex = 0,
                CurrentIntervalDays = 1,
                EaseFactor = 1.9,
                LastRevisedAtUtc = now.AddDays(-1),
                NextRevisionDueUtc = now.AddDays(1),
                LastRecallQuality = 2,
                ConsecutiveStruggles = 1,
                TotalRevisionsCompleted = 1
            },
            // Upcoming strong mastery
            new RevisionSchedule
            {
                TopicId = Top("dependency-injection").Id,
                CurrentStepIndex = 3,
                CurrentIntervalDays = 14,
                EaseFactor = 2.7,
                LastRevisedAtUtc = now.AddDays(-4),
                NextRevisionDueUtc = now.AddDays(10),
                LastRecallQuality = 5,
                TotalRevisionsCompleted = 3
            },
            new RevisionSchedule
            {
                TopicId = Top("http-methods-rest-api").Id,
                CurrentStepIndex = 2,
                CurrentIntervalDays = 7,
                EaseFactor = 2.6,
                LastRevisedAtUtc = now.AddDays(-2),
                NextRevisionDueUtc = now.AddDays(5),
                LastRecallQuality = 4,
                TotalRevisionsCompleted = 2
            }
        );

        db.RevisionRecords.AddRange(
            new RevisionRecord
            {
                TopicId = Top("dependency-injection").Id,
                RevisedAtUtc = now.AddDays(-4),
                PromptTypeUsed = "Explain the concept without notes",
                RecallNotes = "Recalled Transient, Scoped, Singleton, captive dependency trap, and IServiceScopeFactory.",
                ForgottenDetails = "None — instant recall.",
                RecallQuality = 5,
                PreviousIntervalDays = 7,
                NewIntervalDays = 14,
                NextScheduledAtUtc = now.AddDays(10),
                DurationMinutes = 8,
                IsDemo = true
            },
            new RevisionRecord
            {
                TopicId = Top("http-methods-rest-api").Id,
                RevisedAtUtc = now.AddDays(-2),
                PromptTypeUsed = "Apply the concept to a practical scenario",
                RecallNotes = "Mapped PUT idempotency vs PATCH partial updates and 201 Created Location headers.",
                ForgottenDetails = "Briefly double-checked 409 Conflict vs 422 Unprocessable Entity nuances.",
                RecallQuality = 4,
                PreviousIntervalDays = 3,
                NewIntervalDays = 7,
                NextScheduledAtUtc = now.AddDays(5),
                DurationMinutes = 10,
                IsDemo = true
            },
            new RevisionRecord
            {
                TopicId = Top("sql-triggers").Id,
                RevisedAtUtc = now.AddDays(-1),
                PromptTypeUsed = "Identify forgotten information",
                RecallNotes = "Remembered statement-level execution and inserted/deleted tables.",
                ForgottenDetails = "Forgot exact syntax for disabling EF Core OUTPUT clause on triggered tables.",
                RecallQuality = 2,
                PreviousIntervalDays = 3,
                NewIntervalDays = 1,
                NextScheduledAtUtc = now.AddDays(1),
                DurationMinutes = 14,
                IsDemo = true
            }
        );
        await db.SaveChangesAsync();

        // 12. RESOURCES, CODE SNIPPETS, & DOUBT TRACKER
        var res1 = new Resource { Title = "ASP.NET Core Fundamentals & Middleware Docs", UrlOrReference = "https://learn.microsoft.com/en-us/aspnet/core/fundamentals/middleware/", Description = "Official Microsoft documentation detailing request delegates, ordering, and custom middleware classes.", ResourceType = ResourceCategory.OfficialDocs, TagsCsv = "aspnet-core,middleware,pipeline", IsBookmarked = true, IsDemo = true, CreatedAtUtc = now.AddDays(-10) };
        var res2 = new Resource { Title = "EF Core Performance & Efficient Querying Guide", UrlOrReference = "https://learn.microsoft.com/en-us/ef/core/performance/efficient-querying", Description = "Essential reference on projections, AsNoTracking, split queries, and avoiding N+1 pitfalls.", ResourceType = ResourceCategory.OfficialDocs, TagsCsv = "ef-core,performance,linq,sql", IsBookmarked = true, IsDemo = true, CreatedAtUtc = now.AddDays(-6) };
        var res3 = new Resource { Title = "React Official Reference — Thinking in React & Hooks", UrlOrReference = "https://react.dev/learn", Description = "Modern functional React patterns, state colocation, and keeping effects pure.", ResourceType = ResourceCategory.Website, TagsCsv = "react,hooks,frontend", IsBookmarked = true, IsDemo = true, CreatedAtUtc = now.AddDays(-8) };
        var res4 = new Resource { Title = "SQL Server Execution Plans & Indexing Deep Dive", UrlOrReference = "https://learn.microsoft.com/en-us/sql/relational-databases/indexes/clustered-and-nonclustered-indexes-described", Description = "Clustered vs non-clustered B-tree structures, key lookups, and covering INCLUDE columns.", ResourceType = ResourceCategory.Article, TagsCsv = "sql-server,indexing,query-plans", IsBookmarked = false, IsDemo = true, CreatedAtUtc = now.AddDays(-7) };
        db.Resources.AddRange(res1, res2, res3, res4);
        await db.SaveChangesAsync();

        db.ResourceTopics.AddRange(
            new ResourceTopic { ResourceId = res1.Id, TopicId = Top("aspnet-core-middleware").Id },
            new ResourceTopic { ResourceId = res1.Id, TopicId = Top("dependency-injection").Id },
            new ResourceTopic { ResourceId = res2.Id, TopicId = Top("ef-core-navigation-properties").Id },
            new ResourceTopic { ResourceId = res2.Id, TopicId = Top("ef-core-query-performance").Id },
            new ResourceTopic { ResourceId = res3.Id, TopicId = Top("react-components").Id },
            new ResourceTopic { ResourceId = res3.Id, TopicId = Top("react-hooks-state").Id },
            new ResourceTopic { ResourceId = res4.Id, TopicId = Top("sql-indexes-query-plans").Id }
        );

        var snip1 = new CodeSnippet
        {
            Title = "Global Exception Middleware (ASP.NET Core)",
            Description = "Clean centralized exception middleware returning RFC 7807 ProblemDetails JSON without leaking stack traces.",
            Language = "csharp",
            TagsCsv = "aspnet-core,middleware,error-handling",
            Code = "public sealed class GlobalExceptionMiddleware(RequestDelegate next, ILogger<GlobalExceptionMiddleware> logger)\n{\n    public async Task InvokeAsync(HttpContext context)\n    {\n        try\n        {\n            await next(context);\n        }\n        catch (Exception ex)\n        {\n            logger.LogError(ex, \"Unhandled exception on {Method} {Path}\", context.Request.Method, context.Request.Path);\n            context.Response.StatusCode = StatusCodes.Status500InternalServerError;\n            await context.Response.WriteAsJsonAsync(new\n            {\n                title = \"An unexpected server error occurred.\",\n                status = 500,\n                traceId = context.TraceIdentifier\n            });\n        }\n    }\n}",
            IsDemo = true,
            CreatedAtUtc = now.AddDays(-2)
        };

        var snip2 = new CodeSnippet
        {
            Title = "EF Core Slim DTO Projection with AsNoTracking",
            Description = "Eliminates entity tracking overhead and prevents circular navigation serialization.",
            Language = "csharp",
            TagsCsv = "ef-core,linq,dto,performance",
            Code = "var summaries = await db.Topics\n    .AsNoTracking()\n    .Where(t => !t.IsArchived)\n    .OrderBy(t => t.Sector!.DisplayOrder)\n    .Select(t => new TopicSummaryDto(\n        t.Id,\n        t.Name,\n        t.Status.ToString(),\n        t.ActualStudyMinutes,\n        t.JournalEntries.Count))\n    .ToListAsync(ct);",
            IsDemo = true,
            CreatedAtUtc = now.AddDays(-3)
        };

        var snip3 = new CodeSnippet
        {
            Title = "Set-Based SQL Server Audit Trigger",
            Description = "Handles multi-row UPDATE statements safely by joining inserted and deleted virtual tables.",
            Language = "sql",
            TagsCsv = "sql-server,triggers,t-sql",
            Code = "CREATE OR ALTER TRIGGER dbo.trg_Topics_StatusAudit\nON dbo.Topics\nAFTER UPDATE\nAS\nBEGIN\n    SET NOCOUNT ON;\n    IF NOT UPDATE(Status) RETURN;\n\n    INSERT INTO dbo.TopicStatusAudit (TopicId, OldStatus, NewStatus, ChangedAtUtc)\n    SELECT i.Id, d.Status, i.Status, SYSUTCDATETIME()\n    FROM inserted i\n    INNER JOIN deleted d ON i.Id = d.Id\n    WHERE ISNULL(i.Status, '') <> ISNULL(d.Status, '');\nEND;",
            IsDemo = true,
            CreatedAtUtc = now.AddDays(-4)
        };

        var snip4 = new CodeSnippet
        {
            Title = "Typed Generic Fetch Wrapper with AbortController",
            Description = "Reusable TypeScript HTTP helper with structured API error extraction.",
            Language = "typescript",
            TagsCsv = "typescript,fetch,rest-api",
            Code = "export async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {\n  const response = await fetch(url, {\n    ...init,\n    headers: { 'Content-Type': 'application/json', ...init?.headers },\n  });\n  if (!response.ok) {\n    const body = await response.json().catch(() => ({}));\n    throw new Error(body.detail || body.title || `HTTP ${response.status}`);\n  }\n  return response.status === 204 ? (undefined as T) : response.json();\n}",
            IsDemo = true,
            CreatedAtUtc = now.AddDays(-2)
        };

        db.CodeSnippets.AddRange(snip1, snip2, snip3, snip4);
        await db.SaveChangesAsync();

        db.SnippetTopics.AddRange(
            new SnippetTopic { CodeSnippetId = snip1.Id, TopicId = Top("aspnet-core-middleware").Id },
            new SnippetTopic { CodeSnippetId = snip2.Id, TopicId = Top("ef-core-navigation-properties").Id },
            new SnippetTopic { CodeSnippetId = snip3.Id, TopicId = Top("sql-triggers").Id },
            new SnippetTopic { CodeSnippetId = snip4.Id, TopicId = Top("javascript-fetch-api").Id },
            new SnippetTopic { CodeSnippetId = snip4.Id, TopicId = Top("typescript-interfaces-generics").Id }
        );

        db.DoubtRecords.AddRange(
            new DoubtRecord
            {
                TopicId = Top("ef-core-navigation-properties").Id,
                Question = "When should I use `.AsSplitQuery()` instead of `.Select()` DTO projections for nested collections?",
                Description = "When loading a Topic with 4 sibling collections (Journal, Practice, Revisions, Projects), single SQL JOIN creates a Cartesian product.",
                Attempts = "Tested `.Include()` across 4 collections and saw huge duplicated row payloads in SQL Profiler.",
                PossibleSolutions = "1. Project directly to DTO with `.Select()` (subqueries/correlated projections).\n2. Use `.AsSplitQuery()` when full tracked entities are required for domain mutation.",
                FinalExplanation = "",
                Status = DoubtStatus.Investigating,
                IsDemo = true,
                CreatedAtUtc = now.AddDays(-2),
                UpdatedAtUtc = now.AddDays(-1)
            },
            new DoubtRecord
            {
                TopicId = Top("csharp-async-await").Id,
                Question = "Do I need `ConfigureAwait(false)` in ASP.NET Core 10 Web API application code?",
                Description = "Older .NET Framework articles insist on `ConfigureAwait(false)` everywhere to avoid deadlocks.",
                Attempts = "Checked ASP.NET Core SynchronizationContext implementation.",
                PossibleSolutions = "ASP.NET Core removed the legacy `AspNetSynchronizationContext`!",
                FinalExplanation = "In ASP.NET Core application/controller code, `ConfigureAwait(false)` is NOT needed because there is no single-threaded request `SynchronizationContext` to deadlock. It remains useful only inside general-purpose NuGet libraries shared with WPF/WinForms.",
                Status = DoubtStatus.Resolved,
                IsDemo = true,
                CreatedAtUtc = now.AddDays(-9),
                ResolvedAtUtc = now.AddDays(-7),
                UpdatedAtUtc = now.AddDays(-7)
            },
            new DoubtRecord
            {
                TopicId = Top("sql-views").Id,
                Question = "How much write overhead does an Indexed View add to high-frequency INSERT tables?",
                Description = "Want to know the threshold where materialized Indexed Views become slower than pre-aggregated summary tables.",
                Attempts = "Read Microsoft docs on SCHEMABINDING requirements.",
                PossibleSolutions = "Benchmark 10k batch inserts with and without the unique clustered view index.",
                Status = DoubtStatus.Open,
                IsDemo = true,
                CreatedAtUtc = now.AddDays(-4),
                UpdatedAtUtc = now.AddDays(-4)
            }
        );

        // 13. GOALS, MILESTONES, & LEARNING CHANGELOG
        db.LearningGoals.AddRange(
            new LearningGoal { Title = "Daily Deep-Focus Target", Description = "Complete 120 minutes of deliberate study or implementation daily.", PeriodOrCategory = GoalCategory.DailyStudyMinutes, TargetValue = 120, Unit = "minutes", IsDemo = true },
            new LearningGoal { Title = "Weekly .NET & React Engineering Sprint", Description = "Accumulate 12 hours (720 mins) of tracked learning & coding per week.", PeriodOrCategory = GoalCategory.WeeklyStudyMinutes, TargetValue = 720, Unit = "minutes", IsDemo = true },
            new LearningGoal { Title = "Master 18 Core Full-Stack Topics", Description = "Reach evidence-backed Mastered status across backend, SQL, and React foundations.", PeriodOrCategory = GoalCategory.TopicCompletion, TargetValue = 18, Unit = "topics", DeadlineUtc = now.AddDays(30), IsDemo = true },
            new LearningGoal { Title = "Ship PulseTrack Portfolio API & SPA", Description = "Finish all Kanban tasks and integration tests for PulseTrack.", PeriodOrCategory = GoalCategory.ProjectDeadline, TargetValue = 100, CurrentCustomValue = 60, Unit = "percent", DeadlineUtc = now.AddDays(9), IsDemo = true }
        );

        db.Milestones.AddRange(
            new Milestone { Title = "First Neural Cluster", Description = "Master 10 foundational topics across multiple knowledge sectors.", Category = "Mastery", TargetThreshold = 10, AchievedAtUtc = now.AddDays(-4), IsDemo = true },
            new Milestone { Title = "10-Hour Deep Work Engine", Description = "Log 600+ minutes of verified study sessions.", Category = "StudyTime", TargetThreshold = 600, AchievedAtUtc = now.AddDays(-1), IsDemo = true },
            new Milestone { Title = "Own-Words Synthesis", Description = "Write 5 structured Knowledge Journal explanations.", Category = "Journal", TargetThreshold = 5, AchievedAtUtc = null, IsDemo = true },
            new Milestone { Title = "Full-Stack Builder", Description = "Apply 10+ central topics inside real coding projects.", Category = "Project", TargetThreshold = 10, AchievedAtUtc = null, IsDemo = true },
            new Milestone { Title = "25-Topic Mastery Constellation", Description = "Achieve evidence-backed mastery across 25 topics.", Category = "Mastery", TargetThreshold = 25, AchievedAtUtc = null, IsDemo = true }
        );

        db.LearningChangelogs.AddRange(
            new LearningChangelog { EventType = "TopicMastered", Title = "Mastered Dependency Injection & Lifetimes", Summary = "Completed journal synthesis, passed captive-dependency quiz (100%), and applied DI in PulseTrack.", TopicId = Top("dependency-injection").Id, ProjectId = trackerProject.Id, IsDemo = true, OccurredAtUtc = now.AddDays(-4) },
            new LearningChangelog { EventType = "JournalUpdated", Title = "Refined SQL Views Journal (v2)", Summary = "Added predicate pushdown mechanics and Indexed View trade-offs while preserving v1 snapshot.", TopicId = Top("sql-views").Id, IsDemo = true, OccurredAtUtc = now.AddDays(-6) },
            new LearningChangelog { EventType = "ProjectUpdated", Title = "Completed SQL Reporting Views & Trigger Audit Lab", Summary = "Resolved multi-row statement trigger bug and reached 100% completion.", ProjectId = sqlLabProject.Id, TopicId = Top("sql-triggers").Id, IsDemo = true, OccurredAtUtc = now.AddDays(-5) },
            new LearningChangelog { EventType = "PracticeCompleted", Title = "Practiced EF Core Navigation Properties", Summary = "Compared .Include() vs .Select() projections; flagged collection projection for extra practice.", TopicId = Top("ef-core-navigation-properties").Id, IsDemo = true, OccurredAtUtc = now.AddDays(-1) },
            new LearningChangelog { EventType = "StudySessionCompleted", Title = "50m Study Session on ASP.NET Core Middleware", Summary = "Mapped request pipeline delegation order and created GlobalExceptionMiddleware snippet.", TopicId = Top("aspnet-core-middleware").Id, ProjectId = trackerProject.Id, IsDemo = true, OccurredAtUtc = now.AddHours(-6) }
        );

        await db.SaveChangesAsync();
    }
}
